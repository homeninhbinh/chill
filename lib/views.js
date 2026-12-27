// HTML trang chủ, trang phòng và lịch trình. Chỉ nhận dữ liệu đã qua toPublic() trong store.js.
import { creditLine, SIGHT_PHOTOS, sightImage, sightImg } from './anh-diem.js';
import { stayPath } from './cho-o.js';
import { html, jsonForHtml } from './html.js';
import { BUDGETS, EXTRAS, GROUP_EXTRAS, KEEP_DAYS, MAX_GUESTS, MIN_GROUP, PARTIES } from './khach-hoi.js';
import { CHECK_IN, FIRST_HOUR, LAST_HOUR, MAX_DAYS, MAX_STOPS } from './chuyen-di.js';
import { BOATS, GUIDE, adultPrice, hours, PRICE_CHECKED, PRICE_SOURCE, sightPath, ticketTotal } from './diem-choi.js';
import { byGroup, headlineSight } from './geo.js';
import { breadcrumb, distance, jsonLd, km, money, priceRange, real, roomData, roomDescription, roomList, siteData } from './seo.js';

const ICONS = {
  nui: html`<path d="M3 19 9.5 7l4 7 2-3.5L21 19Z"/>`,
  thuyen: html`<path d="M3 14h18c-1.4 3-3.6 4.5-6 4.5H9C6.6 18.5 4.4 17 3 14Zm9-9v9m0-8 5 6h-5"/>`,
  den: html`<path d="M3 10c4-.6 7-2.3 9-5 2 2.7 5 4.4 9 5M6 10v9m12-9v9M4 19h16M10 19v-5h4v5"/>`,
  cho: html`<path d="M5 9h14l-1 11H6L5 9Zm4 3V7a3 3 0 0 1 6 0v5"/>`,
  co: html`<path d="M6 21V3m0 1h12l-3 4 3 4H6"/>`,
  cay: html`<path d="M12 21v-6m0 0H5l3.5-4.5H6L12 3l6 7.5h-2.5L19 15Z"/>`,
};

const ROOM_SHAPE = html`<path d="M4 11 12 4l8 7v9h-5v-6H9v6H4Z"/>`;
const ROOM_ICON = ROOM_SHAPE.toString();

const clock = (minutes) => `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')}`;
const duration = (minutes) => [
  minutes >= 60 && `${Math.floor(minutes / 60)} giờ`,
  minutes % 60 > 0 && `${minutes % 60} phút`,
].filter(Boolean).join(' ');

// Giá luôn là giá một phòng. Ghi rõ ở nơi đứng cạnh sức chứa cả Home, để khách không hiểu là giá thuê cả nhà.
// Giá tham khảo xem ở nơi khác thì luôn có chữ "khoảng".
const price = (room, unit = 'một đêm') => (room.price
  ? html`<span class="gia">${room.priceSource && 'Khoảng '}${room.priceMax ? html`${room.priceSource ? 'từ' : 'Từ'} <b>${money(room.price)}</b> đến <b>${money(room.priceMax)}</b>` : html`<b>${money(room.price)}</b>`} ${unit}</span>`
  : html`<span class="gia">Hỏi giá qua Zalo</span>`);

// `sizes` cho điện thoại khai 60vw, nhỏ hơn thật, để máy màn hình nét chọn ảnh 800 px thay vì ảnh 1800 px.
function picture(photo, alt, { sizes, eager = false } = {}) {
  const srcset = photo.small
    ? `/anh/${photo.small} ${photo.smallWidth}w, /anh/${photo.file} ${photo.width}w` : null;
  return html`<img src="/anh/${photo.file}" ${srcset && html`srcset="${srcset}" sizes="${sizes}"`}
    width="${photo.width}" height="${photo.height}" alt="${alt}" ${eager ? html`fetchpriority="high"` : html`loading="lazy"`} decoding="async">`;
}

const hasCredits = Object.keys(SIGHT_PHOTOS).length > 0;
const HOME_ARTS = 4;
const homeArt = (room) => `/tranh/home-${Number(room.code) % HOME_ARTS + 1}.svg`;
const roomThumbArt = (room, size) => html`<img class="tron" src="${room.photos[0] ? `/anh/${room.photos[0].small ?? room.photos[0].file}` : homeArt(room)}" alt="" width="${size}" height="${size}">`;

const ONE_ROOM = 'một phòng một đêm';
const wholeHome = (room) => room.guests && `Cả Home ở được tối đa ${room.guests} khách`;

const zaloUrl = (settings) => (settings.zalo ? `https://zalo.me/${settings.zalo}` : null);
// `message`: tin nhắn được chép sẵn khi khách bấm nút, xem public/zalo.js.
export const zaloButton = (settings, label, message) => zaloUrl(settings)
  && html`<a class="zalo" href="${zaloUrl(settings)}" target="_blank" rel="noopener"${message && html` data-tin="${message}"`}>${label}</a>`;

export const STAYS_PATH = '/cho-o';
export const GROUP_PATH = '/doan';

// Thẻ cho công cụ tìm kiếm và khi chia sẻ đường dẫn.
const searchTags = ({ settings, title, description, image, path, publicUrl, noindex, data }) => html`<title>${title}</title>
<meta name="description" content="${description}">
<meta property="og:title" content="${title}">
<meta property="og:description" content="${description}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="${settings.siteName}">
<meta property="og:locale" content="vi_VN">
<meta name="twitter:card" content="summary_large_image">
<meta name="robots" content="${noindex ? 'noindex' : 'max-image-preview:large'}">
${settings.googleCode && html`<meta name="google-site-verification" content="${settings.googleCode}">`}
${settings.bingCode && html`<meta name="msvalidate.01" content="${settings.bingCode}">`}
${publicUrl && html`<meta property="og:url" content="${publicUrl}${path}">
<link rel="canonical" href="${publicUrl}${path}">`}
${publicUrl && html`<meta property="og:image" content="${publicUrl}${image ? `/anh/${image}` : '/chia-se.jpg'}">`}
${data}`;

export function layout({ settings, title, description, image, path, publicUrl, version, body, bar, data, noindex, overArt, sights = [] }) {
  const bottom = bar || tabs(settings, path);
  return html`<!doctype html>
<html lang="vi">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="${overArt ? '#8fd3dc' : '#ffffff'}">
${searchTags({ settings, title, description, image, path, publicUrl, noindex })}
<link rel="icon" href="/icon.svg?v=${version}" type="image/svg+xml">
<link rel="apple-touch-icon" href="/logo-180.png?v=${version}">
<link rel="preload" href="/fonts/be-vietnam-pro-vietnamese-600-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/style.css?v=${version}">
<script src="/site.js?v=${version}" defer></script>
${data}
</head>
<body class="${['co-thanh', !bar && 'co-tab', overArt && 'dau-tranh'].filter(Boolean).join(' ')}">
<a class="bo-qua" href="#noi-dung">Tới nội dung chính</a>
<header class="dau">
  <a class="ten-web" href="/"><img src="/icon.svg?v=${version}" alt="" width="36" height="36">${settings.siteName}</a>
  <nav class="dau-lk" aria-label="Các trang chính">
    <a href="/">Bản đồ</a>
    <a href="${TRIP_PATH}"${path === TRIP_PATH && html` aria-current="page"`}>Chuyến đi</a>
    <a class="dau-rong" href="/lich-trinh"${path === '/lich-trinh' && html` aria-current="page"`}>Lịch trình</a>
    <a class="dau-rong" href="${STAYS_PATH}"${path === STAYS_PATH && html` aria-current="page"`}>Chỗ ở</a>
    <a class="dau-rong dau-doan" href="${GROUP_PATH}"${path === GROUP_PATH && html` aria-current="page"`}>Đi theo đoàn</a>
    <a class="dau-rong" href="/cam-nang"${path === '/cam-nang' && html` aria-current="page"`}>Nên ở khu nào</a>
  </nav>
  ${zaloButton(settings, 'Nhắn Zalo')}
</header>
<main id="noi-dung">${body}</main>
<footer class="cuoi">
  <div class="cuoi-trong">
    <div class="cuoi-ten">
      <p class="ten-web">${settings.siteName}</p>
      <p>Phòng ở Ninh Bình, hỏi và đặt qua Zalo${settings.zalo && ` ${settings.zalo}`}.</p>
      ${zaloButton(settings, 'Nhắn Zalo')}
    </div>
    <nav class="cuoi-lk" aria-label="Đi chơi Ninh Bình">
      <div><h2>Lên kế hoạch</h2>
        <a href="/">Bản đồ</a><a href="${TRIP_PATH}">Xếp chuyến đi</a><a href="${STAYS_PATH}">Tất cả homestay, khách sạn</a><a href="${GROUP_PATH}">Tìm chỗ cho đoàn</a><a href="/lich-trinh">Lịch trình 1, 2 và 3 ngày</a><a href="/cam-nang">Nên ở khu nào khi đi Ninh Bình</a>${hasCredits && html`<a href="/nguon-anh">Nguồn ảnh</a>`}</div>
      ${byGroup(sights).map((group) => html`<div${group.id === 'gan' && html` class="cuoi-dai"`}><h2>${group.name}</h2>${group.sights.map((sight) => html`<a href="/di-choi/${sight.id}">${sight.name}</a>`)}</div>`)}
    </nav>
  </div>
</footer>
${bottom}
</body>
</html>`.toString();
}

const sampleNote = (room) => room.sample && html`<span class="mau">Phòng mẫu, ảnh minh hoạ</span>`;

// `trip`: { note, query } khi phòng được xếp theo chuyến đi của khách.
const CARD_PHOTOS = 5;
const ARROWS = { lui: html`<path d="M15 5l-7 7 7 7"/>`, toi: html`<path d="M9 5l7 7-7 7"/>` };
export function roomCard(room, chosen, lead, trip) {
  const near = chosen ? room.sights.find((sight) => sight.id === chosen.id) : headlineSight(room);
  const photos = room.photos.slice(0, CARD_PHOTOS);
  const facts = [`Mã ${room.home}`, room.area, room.beds].filter(Boolean).join(', ');
  return html`<li class="phong${lead && ' phong-dau'}"><a href="${room.url}${trip?.query}">
    <div class="phong-anh">
      ${photos.length ? html`<div class="phong-luot" data-luot>${photos.map((photo, i) => picture(photo, `${room.name}, ảnh ${i + 1}`, { sizes: '(min-width: 60rem) 46vw, 60vw', eager: lead && i === 0 }))}</div>
      ${photos.length > 1 && html`<span class="chua-anh" data-dem-anh>${photos.length} ảnh, vuốt để xem</span>`}` : html`<img src="${homeArt(room)}" alt="" width="640" height="400" loading="lazy" decoding="async"><span class="chua-anh">Tranh minh hoạ, ảnh phòng xin qua Zalo</span>`}
    </div>
    <div class="phong-chu">
      <p class="phong-gan">${trip?.note ?? html`<b>${distance(near.km)}</b> tới ${near.name}`}</p>
      <h2>${room.name}</h2>
      <p class="phong-ta">${facts}</p>
      ${room.types.length > 0 && html`<p class="phong-ta">${room.types.join(', ')}</p>`}
      <p class="phong-gia">${price(room, ONE_ROOM)}</p>
      ${wholeHome(room) && html`<p class="phong-ta">${wholeHome(room)}</p>`}
      ${sampleNote(room)}
    </div>
  </a>${photos.length > 1 && html`<div class="phong-luot-nut"><button type="button" data-luot-toi="-1" aria-label="Ảnh trước của ${room.name}">${icon(ARROWS.lui)}</button><button type="button" data-luot-toi="1" aria-label="Ảnh sau của ${room.name}">${icon(ARROWS.toi)}</button></div>`}</li>`;
}

// Bản đồ Google đợi khách bấm nút rồi mới tải, để không tốn lượt. site.js đổi khung này thành bản đồ.
const mapFrame = ({ src, title, text, button }) => html`<div class="khung-bd" data-khung>
    <p class="khung-bd-ten">${title}</p>
    <p>${text}</p>
    <a class="nut" href="${src}" data-mo="${title}">${button}</a>
  </div>`;

// Giờ đến và giờ về trong đường dẫn, dạng số giờ.
const hoursQuery = ({ arrive, leave }) => [['den', arrive], ['ve', leave]].filter(([, value]) => value !== null).map(([key, value]) => [key, value / 60]);
const hourOptions = (chosen, none) => html`<option value="">${none}</option>${Array.from({ length: LAST_HOUR - FIRST_HOUR + 1 }, (_, i) => FIRST_HOUR + i)
  .map((hour) => html`<option value="${hour}" ${chosen === hour * 60 && html`selected`}>${hour}:00</option>`)}`;

const tripQuery = (trip) => {
  const query = new URLSearchParams([...trip.chosen.map((sight) => ['diem', sight.id]), ['ngay', trip.days], ...hoursQuery(trip)]);
  if (trip.custom) query.set('xep', planOrder(trip.plan));
  return `?${query}`;
};

const about = (value) => `khoảng ${km(value)} km`;

const stopsOf = (day) => day.steps.filter((step) => step.type === 'sight');
const planOrder = (plan) => plan.days.map((day) => stopsOf(day).map(({ sight }) => sight.id).join(',')).join('.');

// Một điểm trong lịch. Nút đổi chỗ chỉ hiện khi có JavaScript, xem chuyen-di.js.
function stopRow({ step, first, last }) {
  const { sight, ride } = step;
  return html`<li class="ngay-choi"><time>${clock(step.at)}</time><div>${sightImg(sight)}<div>
      <h3><a href="${sightPath(sight)}">${sight.name}</a></h3>
      <p class="ngay-ta">${sight.blurb}</p>
      <p class="ghi">${ride && `Chạy xe ${about(ride.km)}, ${ride.minutes} phút. `}Chơi khoảng ${duration(sight.minutes)}.</p></div>
      ${step.late && html`<p class="ngay-muon">Tới giờ này có thể đã muộn. ${GUIDE[sight.id].open}</p>`}
      <p class="doi-cho"><button type="button" data-doi="-1" data-id="${sight.id}" aria-label="Đưa ${sight.name} lên trước" ${first && html`disabled`}>Lên trước</button><button type="button" data-doi="1" data-id="${sight.id}" aria-label="Lùi ${sight.name} lại sau" ${last && html`disabled`}>Lùi sau</button></p></div></li>`;
}

// Hai tuyến thuyền dài trong một ngày thì vừa mệt vừa giống nhau, nên nhắc khách như người ở đây vẫn khuyên.
function boatNote(day, days) {
  const boats = stopsOf(day).map(({ sight }) => sight).filter(({ id }) => BOATS.has(id));
  if (boats.length < 2) return null;
  const total = boats.reduce((sum, { minutes }) => sum + minutes, 0);
  return html`<p class="nhac">${boats.map(({ name }) => name).join(' và ')} đều đi thuyền, cộng lại khoảng ${hours(total)} ngồi thuyền trong một ngày. Bạn nên chọn một nơi cho đỡ mệt${days < MAX_DAYS && ', hoặc thêm ngày để chia ra'}.</p>`;
}

const plainRow = (at, title, note) => html`<li><time>${clock(at)}</time><div><h3>${title}</h3>${note && html`<p class="ghi">${note}</p>`}</div></li>`;

// Lịch từng ngày. Dùng cho cả trang chủ và trang phòng.
export function tripDays({ trip }) {
  if (!trip.plan) return html`<p class="nhac">Hãy chọn ít nhất một chỗ muốn chơi.</p>`;
  const { plan, room, chosen, arrive, leave } = trip;
  const noPrice = chosen.filter(({ id }) => GUIDE[id].adult === null).map(({ name }) => name);
  const all = plan.days.length === trip.days;
  const home = room?.name ?? 'chỗ ở';
  const dayRows = (day, i) => {
    const comes = i === 0 && arrive !== null;
    const goes = all && i === trip.days - 1;
    const nights = trip.days > 1;
    // Về trước trưa thì trả phòng lúc quay về, về muộn hơn thì trả phòng từ sáng rồi gửi đồ.
    const outLate = goes && nights && leave !== null && leave <= 12 * 60;
    const stops = stopsOf(day);
    const morning = comes
      ? plainRow(day.start, arrive < CHECK_IN - 60 ? `Tới ${home}, gửi đồ` : `Tới ${home}, nhận phòng`,
        arrive < CHECK_IN - 60 ? 'Nhiều nhà nhận phòng từ khoảng 14:00. Hẹn trước qua Zalo để gửi đồ nhé.' : null)
      : goes && nights && !outLate && (room || leave !== null)
        ? plainRow(day.start, `Trả phòng, rời ${home}`, 'Nhiều nhà trả phòng trước 12:00. Hỏi trước để gửi đồ lại rồi quay về lấy.')
        : room && plainRow(day.start, `Rời ${home}`);
    const night = goes && leave !== null
      ? plainRow(stops.length ? day.back : leave, day.overEnd ? `Về tới ${home}, trễ hơn ${clock(leave)}`
        : `${outLate ? 'Trả phòng' : nights ? 'Lấy đồ' : 'Về'} ${nights ? 'ở ' : ''}${home}, lên đường lúc ${clock(leave)}`)
      : room && stops.length > 0 && plainRow(day.back, comes && arrive < CHECK_IN - 60 && nights ? `Về ${home}, nhận phòng` : `Về tới ${home}`);
    return html`<ol class="ngay">
        ${stops.length || comes ? morning : null}
        ${day.steps.map((step) => (step.type === 'lunch' ? html`<li class="ngay-nghi"><time>${clock(step.at)}</time><div><h3>Ăn trưa, nghỉ một chút</h3></div></li>`
          : step.type === 'rest' ? html`<li class="ngay-nghi"><time>${clock(step.at)}</time><div><h3>${step.evening ? 'Nghỉ ngơi, chờ tới tối' : 'Nghỉ, chờ mở cửa'}</h3></div></li>`
            : stopRow({ step, first: i === 0 && step === stops[0], last: i === trip.days - 1 && step === stops.at(-1) })))}
        ${night}
      </ol>
      ${!stops.length && html`<p class="ghi ngay-trong">${comes && arrive >= 15 * 60 ? 'Tới muộn nên hôm nay nghỉ ngơi, ăn tối gần chỗ ở.' : goes && leave !== null && leave <= 12 * 60 ? 'Về sớm nên sáng nay để thong thả.' : 'Ngày này còn trống, chọn thêm chỗ chơi nhé.'}</p>`}
      ${boatNote(day, trip.days)}
      ${day.overEnd ? html`<p class="nhac">Lịch này về trễ hơn giờ bạn định đi. Bớt một điểm hoặc chuyển sang ngày khác nhé.</p>`
        : day.tooLong && html`<p class="nhac">Ngày này hơi dày. Bớt một điểm hoặc thêm một ngày sẽ thoải mái hơn.</p>`}`;
  };
  return html`${trip.custom && html`<p class="nhac tu-doi">Bạn đang xem thứ tự tự xếp. <button type="button" data-xep-lai>Để web xếp lại</button></p>`}
    ${plan.days.map((day, i) => html`<section class="ngay-di ngay-${i + 1}">
      <h2>${plan.days.length > 1 ? `Ngày ${i + 1}` : 'Một ngày của bạn'}</h2>
      ${day.km > 0 && html`<p class="ngay-xe">Chạy xe ${about(day.km)}, tổng ${duration(day.minutes)} trên đường</p>`}
      ${dayRows(day, i)}
    </section>`)}
    ${plan.days.length < trip.days && html`<p class="nhac">Mấy điểm này đi gọn trong ${plan.days.length} ngày. Bạn còn ${trip.days - plan.days.length} ngày, chọn thêm chỗ chơi nhé.</p>`}
    ${trip.cut && html`<p class="nhac">Mỗi chuyến xếp được nhiều nhất ${MAX_STOPS} điểm, nên web lấy ${MAX_STOPS} điểm đầu.</p>`}
    <p class="ve">${ticketTotal(chosen) ? html`Vé tham quan khoảng <b>${money(ticketTotal(chosen))}</b> một người lớn` : 'Chuyến này chưa có khoản vé nào'}${noPrice.length > 0 && `, chưa tính ${noPrice.join(', ')}`}</p>
    <p class="ghi">Giá vé theo <a href="${PRICE_SOURCE}" target="_blank" rel="noopener">Ban quản lý Tràng An</a>, xem ngày ${PRICE_CHECKED}. Giờ giấc và thời gian chạy xe máy là ước tính.</p>`;
}

// Tin Zalo có lịch theo giờ, kèm đường dẫn mở lại đúng lịch này để hai bên cùng chỉnh rồi chốt.
export function tripMessage({ trip, room = trip.room, publicUrl }) {
  const { plan, arrive, leave } = trip;
  const query = plan ? `?${new URLSearchParams([['xep', planOrder(plan)], ['ngay', trip.days], ...hoursQuery(trip)]).toString().replaceAll('%2C', ',')}` : '';
  const dayLine = (day, i) => [
    i === 0 && arrive !== null && `${clock(arrive)} tới nơi`,
    ...stopsOf(day).map((step) => `${clock(step.at)} ${step.sight.name}`),
    i === trip.days - 1 && leave !== null && `${clock(leave)} về`,
  ].filter(Boolean).join(', ') || 'chưa chọn chỗ';
  return [
    plan ? `Chào bạn, mình sẽ đi chơi Ninh Bình ${trip.days} ngày.` : 'Chào bạn, mình sắp đi chơi Ninh Bình.',
    ...(plan?.days.map((day, i) => `${trip.days > 1 ? `Ngày ${i + 1}` : 'Lịch dự kiến'}: ${dayLine(day, i)}.`) ?? []),
    room ? `Mình muốn hỏi ${room.name} (${room.home})${publicUrl && `: ${publicUrl}${room.url}${query}`}` : 'Bạn tìm giúp mình phòng tiện cho lịch này nhé.',
    room && (room.price && !room.priceMax && !room.priceSource ? 'Phòng còn trống không ạ?' : 'Còn phòng trống không và giá chính xác là bao nhiêu ạ?'),
  ].filter(Boolean).join('\n');
}


// Nửa dưới của khung hỏi phòng: để lại số Zalo, hoặc tự mở Zalo với tin soạn sẵn.
const leaveBox = ({ settings, message, extras, button }) => html`<div class="hoi-de-so" data-de-so hidden>
      <label>Số Zalo của bạn<input type="tel" name="so" inputmode="tel" autocomplete="tel" maxlength="20" placeholder="09xx xxx xxx" required></label>
      <label>Tên bạn<input type="text" name="ten" autocomplete="name" maxlength="80" placeholder="Không bắt buộc"></label>
      <fieldset><legend>Hỏi giúp thêm</legend>${extras.map((item) => html`<label><input type="checkbox" name="them" value="${item}"><span>${item}</span></label>`)}</fieldset>
      <label class="an" aria-hidden="true">Bỏ trống ô này<input type="text" name="web" tabindex="-1" autocomplete="off"></label>
      <label class="hoi-dong-y"><input type="checkbox" name="dongY" required><span>Đồng ý để ${settings.siteName} dùng số này liên hệ về phòng. Số tự xoá sau ${KEEP_DAYS / 30} tháng, muốn xoá sớm thì nhắn mình.</span></label>
      <button class="nut">${button}</button>
      <p class="hoi-loi" data-de-so-loi role="alert"></p>
      <p class="hoi-hoac">hoặc</p>
    </div>
    <p class="hoi-xong" data-de-so-xong role="status" tabindex="-1" hidden></p>
    <a class="zalo" href="${zaloUrl(settings)}" target="_blank" rel="noopener" data-gui>Chép tin và mở Zalo</a>
    <p class="ghi" data-gui-xong role="status">Zalo mở ra thì dán vào ô chat rồi gửi.</p>
    <details class="hoi-tin-san"><summary>Xem tin soạn sẵn</summary><label class="tin">Sửa tin nếu muốn<textarea rows="7" data-tin>${message}</textarea></label></details>
    <p class="ghi">Đây chỉ là tin hỏi, chưa phải đặt phòng. Web không thu tiền.</p>`;

// Khung hỏi phòng: khách điền ngày, web soạn tin, bấm một nút là chép tin và mở Zalo.
const askBox = ({ settings, message, room, arrive = null }) => settings.zalo && html`<form class="hoi-tin" data-hoi data-ma="${room?.code ?? 0}"${room?.price && !room.priceSource && html` data-gia="${room.price}"`}${room?.priceMax && !room.priceSource && html` data-gia-den="${room.priceMax}"`}>
    ${room?.types.length > 0 && html`<label class="hoi-loai">Loại phòng<select name="loai"><option value="">Chưa chọn</option>${room.types.map((type) => html`<option>${type}</option>`)}</select></label>`}
    <div class="hoi-ngay">
      <label>Ngày đến<input type="date" name="den"></label>
      <label>Ngày về<input type="date" name="ve"></label>
      <label>Số khách<input type="number" name="khach" min="1" max="100" inputmode="numeric"></label>
      <label>Giờ đến<select name="gio">${hourOptions(arrive, 'Chưa rõ')}</select></label>
    </div>
    <p class="hoi-ngay-nao" data-giua-tuan role="status"></p>
    <p class="hoi-ngay-nao" data-di-doan hidden>Bạn đi từ ${MIN_GROUP} người? <a href="${GROUP_PATH}" data-tu="${MIN_GROUP}">Gửi yêu cầu cho cả đoàn</a> để ghi thêm số phòng và ngân sách.</p>
    <p class="ghi">Nhiều nhà nhận phòng từ khoảng 14:00, mỗi nhà một khác. Đến sớm hoặc muộn thì hẹn trước qua Zalo nhé.</p>
    <p class="tam-tinh" data-tam-tinh role="status"></p>
    ${leaveBox({ settings, message, extras: EXTRAS, button: 'Nhờ hỏi phòng trống và giá' })}
  </form>`;

const options = (list, empty) => html`<option value="">${empty}</option>${list.map((item) => html`<option>${item}</option>`)}`;

// Khung cho đoàn: một yêu cầu, chủ web tìm chỗ rồi nhắn lại.
export const groupBox = ({ settings }) => settings.zalo && html`<form class="hoi-tin" data-hoi data-doan data-ma="0">
    <div class="hoi-ngay">
      <label>Ngày đến<input type="date" name="den"></label>
      <label>Ngày về<input type="date" name="ve"></label>
      <label>Số người<input type="number" name="khach" min="${MIN_GROUP}" max="${MAX_GUESTS}" inputmode="numeric" required></label>
      <label>Số phòng<input type="number" name="phong" min="1" max="200" inputmode="numeric" placeholder="Chưa rõ"></label>
      <label class="hoi-ca-hang">Giá mong muốn mỗi phòng một đêm<select name="nganSach">${options(BUDGETS, 'Chưa rõ, tư vấn giúp')}</select></label>
      <label>Đoàn của bạn<select name="nhom">${options(PARTIES, 'Chưa chọn')}</select></label>
      <label>Giờ đến<select name="gio">${hourOptions(null, 'Chưa rõ')}</select></label>
    </div>
    <p class="hoi-ngay-nao" data-giua-tuan role="status"></p>
    ${leaveBox({ settings, extras: GROUP_EXTRAS, button: 'Nhờ tìm chỗ cho đoàn', message: 'Chào bạn, đoàn mình muốn đi Ninh Bình.\nBạn tìm giúp mình chỗ còn đủ phòng và báo giá nhé.' })}
  </form>`;

// Các chỗ ở trong danh sách, mỗi chỗ một ảnh. `query`: chuyến đi khách đang xếp, để trang riêng mở đúng lịch đó.
export const stayTiles = (stays, query = '') => html`<ul class="gan-chuyen">${stays.map((stay) => html`<li><a href="${stayPath(stay)}${query}"><img src="/anh/${stay.bia}" alt="" width="320" height="240" loading="lazy"><b>${stay.ten}</b><small>${stay.loai || 'Chỗ ở'}, ${stay.khu}</small>${stay.gia && html`<small class="gan-gia">${stay.nguonGia ? 'khoảng ' : stay.giaDen && 'từ '}${money(stay.gia)}</small>`}</a></li>`)}</ul>`;

// Phòng xếp theo tổng thời gian chạy xe của cả chuyến.
export function tripRooms({ trip, settings, publicUrl }) {
  const { plan, room, ranked, nearby = [] } = trip;
  const query = tripQuery(trip);
  const note = (item) => item.plan && html`<b>${duration(item.plan.minutes)}</b> chạy xe cả chuyến`;
  const rest = ranked.filter((item) => item.room !== room);
  const best = ranked[0]?.room === room;
  let heading = nearby.length ? 'Chỗ ở gần chuyến này' : 'Mình tìm phòng cho bạn';
  let text = nearby.length ? 'Bấm một chỗ để xem ảnh và vị trí, hoặc gửi lịch qua Zalo để mình tìm phòng còn trống.' : 'Gửi lịch này qua Zalo, mình tìm phòng tiện đường cho bạn.';
  if (room) {
    heading = best ? 'Ở đây là tiện nhất' : 'Phòng bạn đang chọn';
    text = `Ở ${ranked[0].room.name} thì chuyến này chạy xe ít nhất.`;
  } else if (rest.length) {
    heading = 'Chưa biết nên ở đâu?';
    text = 'Chọn chỗ chơi ở trên để web tìm phòng tiện nhất, hoặc nhắn Zalo hỏi ngay.';
  }
  return html`<div class="o-dau-hai">
    <div>
      <h2>${heading}</h2>
      <p>${text}</p>
      ${room && html`<ul class="ds-phong">${roomCard(room, null, false, { query, note: note({ plan }) })}</ul>${whyArea}`}
      ${nearby.length > 0 && html`${room && html`<h3 class="gan-them">Chỗ ở khác gần chuyến này</h3>`}${stayTiles(nearby, query)}`}
    </div>
    <div class="hoi-phong" id="hoi-phong"><h2>Hỏi phòng cho chuyến này</h2>${askBox({ settings, room, message: tripMessage({ trip, publicUrl }), arrive: trip.arrive })}</div>
  </div>
  ${rest.length > 0 && html`<h2 class="phong-khac">${room ? 'Các phòng khác cho chuyến này' : 'Các phòng đang có'}</h2>
    <ul class="ds-phong">${rest.map((item) => roomCard(item.room, null, false, { query, note: note(item) }))}</ul>`}`;
}

// Hai dòng nhỏ trong thanh 3 bước: đã chọn mấy chỗ, và chuyến dài bao nhiêu.
export const tripSteps = ({ plan, chosen, days }) => (plan
  ? [`${chosen.length} chỗ`, `${days} ngày, ${km(plan.km)} km`] : ['chưa chọn', 'chưa có lịch']);
const stepBar = (trip, className) => {
  const [picked, ride] = tripSteps(trip);
  return html`<nav class="buoc ${className}" aria-label="Các bước" data-buoc><ol>
    <li><a href="#chuyen-di" aria-current="step"><b>Chọn chỗ</b><small data-buoc-tin="0">${picked}</small></a></li>
    <li><a href="#lich"><b>Xem lịch</b><small data-buoc-tin="1">${ride}</small></a></li>
    <li><a href="#hoi-phong"><b>Hỏi phòng</b><small>qua Zalo</small></a></li></ol></nav>`;
};

// Chuyến mẫu cho khách chưa biết chọn gì. Là đường dẫn thường, có JavaScript thì đổi ngay tại chỗ.
const SAMPLES = [
  ['Lần đầu tới', 1, ['hang-mua', 'trang-an', 'hoa-lu']],
  ['Đi 2 ngày 1 đêm', 2, ['hang-mua', 'tam-coc', 'bich-dong', 'trang-an', 'hoa-lu', 'tuyet-tinh-coc']],
  ['Có trẻ em', 1, ['cuc-phuong', 'bao-ton-gau']],
  ['Đi chùa, di tích', 1, ['bich-dong', 'hoa-lu', 'bai-dinh']],
];
const samples = ({ action, trip }) => html`<div class="chuyen-mau"><p>Chưa biết chọn gì? Bấm một chuyến mẫu</p>
    <ul>${SAMPLES.map(([name, days, ids]) => {
      const query = new URLSearchParams(ids.map((id) => ['diem', id]));
      query.set('ngay', days);
      const same = trip.days === days && trip.chosen.length === ids.length && trip.chosen.every(({ id }) => ids.includes(id));
      return html`<li><a href="${action}?${query}#chuyen-di" data-mau${same && html` aria-current="true"`}>${name}</a></li>`;
    })}<li><button type="button" data-bo-het hidden>Bỏ chọn hết</button></li></ul></div>`;

const whyArea = html`<details class="vi-sao"><summary>Vị trí trên bản đồ có đúng không?</summary>
    <p>Chấm nằm ở đúng vị trí trong dữ liệu bản đồ. Chỗ nào web chưa chắc vị trí thì có vòng tròn quanh chấm. Trước khi tới, bạn nhắn Zalo để hỏi phòng và đường vào.</p></details>`;

export const tripSummary = ({ plan, chosen, days }) => (plan
  ? `${chosen.length} điểm, ${days} ngày, ${km(plan.km)} km`
  : 'Chưa chọn điểm nào');

const mapRoom = (room) => ({
  id: room.id, ma: room.code, home: room.home, name: room.name, place: room.place, price: room.price ? `${room.priceMax ? 'từ ' : ''}${money(room.price)}` : 'Hỏi giá',
  photo: room.photos[0] ? room.photos[0].small ?? room.photos[0].file : null, gia: room.price, near: headlineSight(room).name,
});

// Phần của chuyến đi mà bản đồ cần. Không có địa chỉ và ghi chú riêng.
// Tải sẵn các tệp mà mã bản đồ cần, để trình duyệt không phải chờ từng tệp một.
const modules = (version, ...names) => names.map((name) => html`<link rel="modulepreload" href="/${name}.js?v=${version}">`);

export const tripForMap = ({ plan, room, lines }) => ({
  room: room?.id ?? null,
  order: plan ? planOrder(plan) : '',
  days: plan ? plan.days.map((day, i) => ({
    line: lines[i] ?? [],
    stops: day.steps.filter((step) => step.type === 'sight').map((step) => ({ id: step.sight.id, at: clock(step.at) })),
  })) : [],
});

// Chỗ khách chọn điểm chơi, số ngày, và thấy chuyến đi trên bản đồ. Không có JavaScript thì biểu mẫu vẫn chạy.
function planner({ heading, intro, sights, rooms, trip, only, action, maps, version }) {
  const picked = new Set(trip.chosen.map((sight) => sight.id));
  return html`<section class="chuyen${!maps.free && ' chuyen-khong-ban-do'}" id="chuyen-di" data-chuyen${only && html` data-phong="${only.id}"`}>
  <div class="chuyen-dau">${!only && stepBar(trip, 'buoc-tren')}${heading}<p>${intro}</p></div>
  <div class="chuyen-tren">
  ${maps.free && html`<div class="chuyen-ban-do"><div class="bd-ban-do" id="ban-do"><p role="status" id="bd-bao">Đang mở bản đồ</p></div>
    <button type="button" class="bd-lop" data-lop data-tren-ban-do hidden><span>Vệ tinh 3D</span></button>
    <div class="chuyen-nut" data-tren-ban-do><button type="button" data-kin hidden>Phóng to</button><button type="button" data-bay-thu hidden>Bay thử chuyến</button></div>
    <p class="dang-bay" data-dang-bay hidden></p></div>`}
  <form class="chuyen-chon" method="get" action="${action}#chuyen-di" data-chon data-nhieu-nhat="${MAX_STOPS}">
    ${samples({ action, trip })}
    <fieldset class="so-ngay"><legend>Đi mấy ngày</legend>
      ${Array.from({ length: MAX_DAYS }, (_, i) => html`<label><input type="radio" name="ngay" value="${i + 1}" ${trip.days === i + 1 && html`checked`}><span>${i + 1} ngày</span></label>`)}
    </fieldset>
    <fieldset class="gio-den-ve"><legend>Giờ đến và giờ về, nếu đã biết</legend>
      <label>Ngày đầu tới lúc<select name="den">${hourOptions(trip.arrive, 'Chưa rõ')}</select></label>
      <label>Ngày cuối về lúc<select name="ve">${hourOptions(trip.leave, 'Chưa rõ')}</select></label>
    </fieldset>
    ${byGroup(sights).map((group) => html`<fieldset><legend>${group.name}</legend><div class="hang-diem">
      ${group.sights.map((sight) => html`<label class="o-diem"><input type="checkbox" name="diem" value="${sight.id}" ${picked.has(sight.id) && html`checked`}>
        <span>${sightImg(sight)}<span><b>${sight.name}</b><small>chơi ${hours(sight.minutes)}</small></span></span></label>`)}</div>
    </fieldset>`)}
    <p class="nhac" data-du role="status" hidden>Đủ ${MAX_STOPS} điểm rồi. Bỏ bớt một điểm để chọn điểm khác.</p>
    <button class="nut" data-xep>Xếp chuyến đi</button>
  </form>
  </div>
  <p class="chi-doc" role="status" data-tom-tat></p>
  <div class="chuyen-lich" id="lich" data-lich>${tripDays({ trip })}</div>
</section>
${maps.free && html`<script type="application/json" id="du-lieu">${jsonForHtml({
    sights: sights.map((sight) => mapSight(sight)), rooms: rooms.map(mapRoom), roomIcon: ROOM_ICON, trip: tripForMap(trip), tiles: maps.tiles,
  })}</script>
${modules(version, 'nen-ban-do', 'ghim')}
<script src="/chuyen-di.js?v=${version}" type="module"></script>`}`;
}

export function homePage({ rooms, sights, trip, asked, settings, ...page }) {
  const body = html`<section class="mo-dau">
  <picture><source media="(max-width: 45.99rem)" srcset="/tranh/trang-chu-doc.svg?v=${page.version}" width="800" height="1000"><img src="/tranh/trang-chu.svg?v=${page.version}" alt="" width="1600" height="800" fetchpriority="high"></picture>
  <div class="mo-dau-chu">
    <h1>Bạn muốn chơi gì ở Ninh Bình?</h1>
    <p>Chọn chỗ chơi, web lo lịch, đường đi và phòng tiện nhất.</p>
    <p class="mo-dau-nut"><a class="nut" href="#chuyen-di">Xếp chuyến đi</a><a class="nut nut-trang" href="/">Xem bản đồ</a></p>
  </div>
</section>
${planner({
    heading: html`<h2>Chọn chỗ bạn thích</h2>`,
    intro: `${asked ? '' : 'Web chọn sẵn vài chỗ để bạn xem thử. '}Bấm tranh để thêm hoặc bớt, tối đa ${MAX_STOPS} chỗ.`,
    sights, rooms, trip, action: page.maps.free ? TRIP_PATH : '/', maps: page.maps, version: page.version,
  })}
${!page.maps.free && html`<section class="bd-muc">${mapFrame({
    src: '/ban-do', title: 'Các phòng trên địa hình Ninh Bình',
    text: 'Bấm vào một phòng để xem ảnh và khoảng cách tới từng điểm du lịch.', button: 'Mở bản đồ 3D',
  })}</section>`}
<section class="o-dau" data-o-dau>${tripRooms({ trip, settings, publicUrl: page.publicUrl })}</section>
<section class="xem-them">
  <h2>Xem thêm trước khi đi</h2>
  <ul>
    <li><a href="/"><img src="/tranh/thung-ui.svg" alt="" width="640" height="400" loading="lazy"><span><b>Bản đồ lớn</b>Mọi chỗ ở và chỗ chơi quanh Ninh Bình</span></a></li>
    <li><a href="${STAYS_PATH}"><img src="/tranh/home-3.svg" alt="" width="640" height="400" loading="lazy"><span><b>Danh sách chỗ ở</b>Tên homestay, khách sạn theo từng khu</span></a></li>
    <li><a href="/lich-trinh"><img src="/tranh/tam-coc.svg" alt="" width="640" height="400" loading="lazy"><span><b>Lịch trình gợi ý</b>Đi 1, 2 hoặc 3 ngày thì ghé đâu</span></a></li>
    <li><a href="/cam-nang"><img src="/tranh/home-1.svg" alt="" width="640" height="400" loading="lazy"><span><b>Nên ở khu nào</b>So sánh bốn khu, giá vé và khoảng cách</span></a></li>
  </ul>
</section>`;
  return layout({
    ...page, settings, sights, body, path: page.maps.free ? TRIP_PATH : '/', overArt: true,
    title: page.maps.free ? `Xếp chuyến đi Ninh Bình 1, 2 và 3 ngày, ${settings.siteName}` : `${settings.siteName}: đi chơi Tràng An, Tam Cốc và chọn homestay`,
    description: 'Chọn điểm muốn đi chơi ở Ninh Bình, xem lịch trình, giá vé và homestay gần Tràng An, Tam Cốc, Hang Múa, rồi nhắn Zalo để đặt phòng.',
    image: rooms[0]?.photos[0]?.file,
    data: jsonLd(page.publicUrl, ...siteData({ settings, publicUrl: page.publicUrl }),
      roomList(page.publicUrl, 'Phòng ở Ninh Bình', real(rooms))),
    bar: settings.zalo && stepBar(trip, 'thanh'),
  });
}

const sightPicture = (sight) => html`<img class="tron" src="${sightImage(sight).small ?? sightImage(sight).src}" alt="" width="96" height="96" loading="lazy">`;

// Khoảng trống giữa hai điểm tỉ lệ với số km chênh nhau, chia thành 9 mức trong style.css.
const RULER = 8;
function ruler(room) {
  let previous = 0;
  return html`<ol class="thuoc">
    <li class="thuoc-phong">${roomThumbArt(room, 112)}
      <div><h3>${room.name}</h3><p>Bạn ở quanh khu vực này</p></div></li>
    ${room.sights.slice(0, RULER).map((sight, i) => {
      const gap = Math.min(8, Math.round((sight.km - previous) * 3));
      previous = sight.km;
      return html`<li class="cach-${gap}${i === 0 && ' gan-nhat'}">${sightPicture(sight)}
        <div><h3>${sight.name}</h3><p>${sight.blurb}</p></div>
        <span class="thuoc-km">${distance(sight.km)}${sight.ride && html`<small>${sight.ride} phút</small>`}</span></li>`;
    })}
  </ol>
  ${room.sights.length > RULER && html`<details class="xa-hon"><summary>Xem ${room.sights.length - RULER} chỗ xa hơn</summary>
    <ul class="bang-km">${room.sights.slice(RULER).map((sight) => html`<li><a href="${sightPath(sight)}">${sight.name}</a><b>${distance(sight.km)}${sight.ride && `, ${sight.ride} phút`}</b></li>`)}</ul></details>`}`;
}

export function roomPage({ room, trip, asked, settings, ...page }) {
  const { place, photos } = room;
  const facts = [['Loại', room.kind], ['Khu vực', room.area], ['Cả Home ở được', room.guests && `Tối đa ${room.guests} khách`], ['Giường', room.beds]]
    .filter(([, value]) => value);
  const body = html`
<section class="xem-anh" aria-label="Ảnh phòng">
  ${photos.length
    ? html`<ul class="anh-ds" data-anh>${photos.map((photo, i) => html`<li><a href="/anh/${photo.file}">${picture(photo, `${room.name}, ảnh ${i + 1} trên ${photos.length}`, { sizes: i ? '(min-width: 60rem) 30vw, 60vw' : '(min-width: 60rem) 62vw, 60vw', eager: i === 0 })}</a></li>`)}</ul>
      ${photos.length > 4 && html`<a class="xem-het" href="/anh/${photos[4].file}" data-xem-het>Xem cả ${photos.length} ảnh</a>`}`
    : html`<div class="tranh-phong"><img src="${homeArt(room)}" alt="" width="640" height="400" fetchpriority="high"><p>Đây là tranh minh hoạ. Nhắn Zalo để xin ảnh thật của phòng nhé.</p></div>`}
</section>
<div class="chi-tiet">
  <div class="chi-tiet-chinh">
    <h1>${room.name}</h1>
    <p class="phong-ta">Mã ${room.home}</p>
    ${sampleNote(room)}
    ${room.stay && html`<p class="hoi-giup">${room.direct ? 'Web làm việc trực tiếp với chủ nhà. Bạn để lại ngày đi, web báo lại phòng trống và giá đúng ngày đó.' : 'Trang này do web giới thiệu, không phải trang của chỗ ở. Bạn để lại ngày đi, web hỏi giúp phòng trống và giá.'}</p>`}
    <dl class="so-lieu">${facts.map(([label, value]) => html`<div><dt>${label}</dt><dd>${value}</dd></div>`)}</dl>
    ${room.description && html`<div class="mo-ta">${room.description.split(/\n+/).map((line) => html`<p>${line}</p>`)}</div>`}
    ${room.types.length > 0 && html`<h2>Các loại phòng</h2><ul class="loai-phong">${room.types.map((type) => html`<li>${type}</li>`)}</ul>
    <p class="ghi">Mỗi loại một giá. Nhắn Zalo để hỏi giá chính xác cho ngày bạn đi.</p>`}
    ${room.amenities.length > 0 && html`<h2>Trong phòng có</h2><ul class="tien-nghi">${room.amenities.map((item) => html`<li>${item}</li>`)}</ul>`}
  </div>
  <aside class="hoi-phong" id="hoi-phong">
    <p>${price(room, ONE_ROOM)}</p>
    ${room.priceSource && html`<p class="ghi">Giá tham khảo theo ${room.priceSource}, có thể khác theo ngày và loại phòng.</p>`}
    ${askBox({ settings, room, message: tripMessage({ trip: asked ? trip : { plan: null }, room, publicUrl: page.publicUrl }), arrive: trip.arrive })}
    <p>Nhắn Zalo để hỏi phòng và đường vào</p>
  </aside>
</div>
${planner({
    heading: html`<h2>Đi chơi từ phòng này</h2>`,
    intro: 'Chọn chỗ chơi, web lo lịch và đường đi.',
    sights: room.sights, rooms: [room], trip, only: room, action: room.url, maps: page.maps, version: page.version,
  })}
<section class="vi-tri" id="vi-tri" aria-labelledby="vi-tri-ten">
  <div class="vi-tri-hai">
  <div class="vi-tri-dau">
    <h2 id="vi-tri-ten">Phòng gần những đâu</h2>
    <p>${room.place.radius > 0 && 'Vị trí của chỗ này là gần đúng. '}${room.byRoad ? 'Số km và số phút theo đường đi xe máy, là ước tính.' : 'Khoảng cách theo đường chim bay.'}</p>
    <p class="giau">Nhắn Zalo để hỏi phòng và đường vào</p>
  </div>
  ${ruler(room)}
  </div>
  ${page.maps.room && mapFrame({
    src: `/ban-do/${room.id}`, title: `${room.name} trên bản đồ`,
    text: 'Bấm một điểm du lịch để xem đường đi từ phòng.', button: 'Xem trên bản đồ thật',
  })}
  ${!page.maps.room && !page.maps.free && mapFrame({
    src: `/ban-do?phong=${room.id}`, title: `${room.name} trên địa hình Ninh Bình`,
    text: 'Xem phòng nằm ở đâu giữa các điểm du lịch.', button: 'Mở bản đồ 3D',
  })}
</section>
<dialog class="phong-to" aria-label="Ảnh phóng to">
  <img alt="">
  <div><button type="button" data-lui>Ảnh trước</button><span data-dem></span><button type="button" data-toi>Ảnh sau</button><button type="button" data-dong>Đóng</button></div>
</dialog>`;
  const nearest = headlineSight(room);
  return layout({
    ...page, settings, sights: room.sights, body, path: room.url, noindex: room.sample || !room.photos.length || (room.stay && !room.direct),
    title: `${room.name} ở Ninh Bình, cách ${nearest.name} ${distance(nearest.km)}`,
    description: roomDescription(room),
    data: !room.sample && (!room.stay || room.direct) && jsonLd(page.publicUrl, breadcrumb(page.publicUrl, [room.name, room.url]),
      roomData({ room, settings, publicUrl: page.publicUrl })),
    image: photos[0]?.file,
    bar: settings.zalo && html`<div class="thanh">${price(room)}<a class="zalo" href="#hoi-phong">Hỏi phòng</a></div>`,
  });
}

// Google tìm nonce cho kiểu chữ của họ trong thẻ <style nonce> đầu tiên, nên cần một thẻ <style> trống.
// Chỉ bản đồ Google cần nonce trong CSP.
const sign = (nonce) => nonce && html` nonce="${nonce}"`;

const mapLayout = ({ title, version, nonce, body, data, full, head }) => html`<!doctype html>
<html lang="vi">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#ffffff">
${head || html`<meta name="robots" content="noindex">
<title>${title}</title>`}
<link rel="icon" href="/icon.svg?v=${version}" type="image/svg+xml">
<link rel="apple-touch-icon" href="/logo-180.png?v=${version}">
<link rel="stylesheet" href="/style.css?v=${version}"${sign(nonce)}>
${!nonce && html`<link rel="stylesheet" href="/maplibre/maplibre-gl.css?v=6.23.1">${modules(version, 'nen-ban-do', 'ghim', 'zalo', 'bang-keo', 'bo-anh')}`}
<link rel="stylesheet" href="/ban-do.css?v=${version}"${sign(nonce)}>
${nonce && html`<style nonce="${nonce}"></style>`}
<script type="application/json" id="du-lieu"${sign(nonce)}>${jsonForHtml(data)}</script>
<script src="/${nonce ? 'ban-do' : 'dia-hinh'}.js?v=${version}" type="module"${sign(nonce)}></script>
</head>
<body class="bd${full && ' bd-kin'}">
${full ?? html`<main class="bd-hai">
  <div class="bd-ban-do" id="ban-do"><p role="status" id="bd-bao">Đang mở bản đồ</p></div>
  <div class="bd-bang">${body}</div>
</main>`}
</body>
</html>`.toString();

const mapSight = (sight, place) => ({
  id: sight.id, name: sight.name, lat: sight.lat, lng: sight.lng, photo: sight.photo, icon: ICONS[sight.icon].toString(),
  ...(sight.group === 'xa' && { far: true }),
  ...(place && { km: sight.km, label: distance(sight.km) }),
});

const icon = (path) => html`<svg viewBox="0 0 24 24" aria-hidden="true">${path}</svg>`;
const MAP_ICONS = {
  lui: html`<path d="M19 12H5m6-6-6 6 6 6"/>`,
  xoa: html`<path d="m6 6 12 12M18 6 6 18"/>`,
  duong: html`<path d="M12 3 21 12 12 21 3 12Zm-3 11v-3h6m-2-2 2 2-2 2"/>`,
  phong: ROOM_SHAPE,
  tim: html`<path d="M12 20s-7.5-4.6-7.5-10.2A4.2 4.2 0 0 1 12 7.2a4.2 4.2 0 0 1 7.5 2.6C19.5 15.4 12 20 12 20Z"/>`,
  ban_do: html`<path d="M12 21s7-6.2 7-11.5a7 7 0 1 0-14 0C5 14.8 12 21 12 21Z"/><circle cx="12" cy="9.5" r="2.5"/>`,
  chuyen: html`<circle cx="6" cy="18.5" r="2"/><circle cx="18" cy="5.5" r="2"/><path d="M8 18.5h7.5a3.25 3.25 0 0 0 0-6.5h-7a3.25 3.25 0 0 1 0-6.5H16"/>`,
  cam_nang: html`<path d="M12 6.5C10 5 7 4.500 4 5v13c3-.5 6 0 8 1.500 2-1.500 5-2 8-1.500V5c-3-.5-6 0-8 1.500Zm0 0v13"/>`,
  zalo: html`<path d="M4 5h16v11.5H11L6.5 20v-3.5H4Z"/>`,
};
const STAY_KINDS = ['Homestay', 'Khách sạn', 'Resort', 'Bungalow, villa', 'Nhà nghỉ', 'Hostel'];
const PRICE_BANDS = [['0-500000', 'Dưới 500.000đ'], ['500000-1000000', '500.000đ đến 1 triệu'], ['1000000-', 'Trên 1 triệu']];

export const TRIP_PATH = '/chuyen-di';
// Thanh dưới cùng trên điện thoại, giống nhau ở mọi trang để khách luôn biết đường về bản đồ.
export const tabs = (settings, current) => html`<nav class="tab" aria-label="Các phần chính">${[
  ['/', 'ban_do', 'Bản đồ'], [TRIP_PATH, 'chuyen', 'Chuyến đi'], ['/cam-nang', 'cam_nang', 'Cẩm nang'],
].map(([path, name, label]) => html`<a href="${path}" target="_top"${path === current && html` aria-current="page"`}>${icon(MAP_ICONS[name])}${label}</a>`)}${settings.zalo
  && html`<a href="${zaloUrl(settings)}" target="_blank" rel="noopener" data-tin="Chào bạn, mình muốn hỏi phòng ở Ninh Bình.">${icon(MAP_ICONS.zalo)}Nhắn Zalo</a>`}</nav>`;
const roomThumb = (room) => (room.photos[0]
  ? html`<img src="/anh/${room.photos[0].small ?? room.photos[0].file}" alt="" width="64" height="64" loading="lazy">`
  : html`<img src="${homeArt(room)}" alt="" width="64" height="64" loading="lazy">`);
const closeCard = html`<button type="button" class="bd-dong" data-ve aria-label="Đóng">${icon(MAP_ICONS.xoa)}</button>`;

const saveButton = html`<button type="button" class="bd-tron bd-luu" data-luu aria-pressed="false" aria-label="Lưu chỗ này">${icon(MAP_ICONS.tim)}</button>`;
const directions = ({ lat, lng }) => `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;
const directionLink = (place) => html`<a class="bd-phu" href="${place ? directions(place) : 'https://www.google.com/maps'}" target="_blank" rel="noopener"${!place && html` data-chi-duong`}>${icon(MAP_ICONS.duong)}Chỉ đường</a>`;

// Thẻ của một điểm du lịch. Giờ mở cửa và ghi chú nằm trong mục mở thêm.
function sightCard({ sight }) {
  const guide = GUIDE[sight.id];
  return html`<article data-the="diem:${sight.id}" hidden>
    <div class="bd-dau"><h2 tabindex="-1">${sight.name}</h2>${closeCard}</div>
    <p class="bd-ta">Vé ${adultPrice(sight.id)} · chơi ${hours(sight.minutes)}</p>
    <p class="bd-nut"><button type="button" class="nut" data-gan="${sight.id}">Chỗ ở gần đây</button>${directionLink(sight)}
      <a class="bd-phu" href="${sightPath(sight)}" target="_top">Chi tiết</a></p>
    ${sightImg(sight, { describe: true, className: 'bd-anh-diem', sizes: '400px' })}${creditLine(sight)}
    <p class="bd-doan">${sight.blurb}</p>
    <p class="ghi">${guide.open}${!sight.confirmed && ' Vị trí trên bản đồ là gần đúng.'}</p>
  </article>`;
}

function mapRoomCard({ room, settings, publicUrl }) {
  return html`<article data-the="phong:${room.id}" hidden>
      <div class="bd-dau"><h2 tabindex="-1">${room.name}</h2>${saveButton}${closeCard}</div>
      <p class="bd-ta">Gần ${headlineSight(room).name}${room.types.length > 0 && ` · ${room.types.join(', ')}`} · ${room.home}</p>
      <p>${price(room)}</p>
      ${sampleNote(room)}
      <p class="bd-nut">${settings.zalo && html`<a class="nut" href="${room.url}#hoi-phong" target="_top">Hỏi phòng</a>`}${zaloButton(settings, 'Nhắn Zalo', tripMessage({ trip: { plan: null }, room, publicUrl }))}${directionLink(room.place)}<a class="bd-phu" href="${room.url}" target="_top">Xem phòng</a></p>
      ${room.photos.length > 0 && html`<ul class="bd-anh" tabindex="0" aria-label="Ảnh ${room.name}">${room.photos.map((photo, i) => html`<li><img src="/anh/${photo.small ?? photo.file}" alt="${room.name}, ảnh ${i + 1}" width="320" height="240" loading="lazy"></li>`)}</ul>`}
      <h3>Từ đây đi chơi</h3>
      <ul class="bd-km" data-km></ul>
    </article>`;
}

// Bản đồ kín màn hình, cũng là trang chủ: ô tìm và nút lọc nổi phía trên, danh sách và thẻ kéo lên từ phía dưới.
// Danh sách chỗ ở do dia-hinh.js điền theo khung bản đồ đang xem.
function freeMapPage({ rooms, sights, selected, stay, near, settings, publicUrl, version, maps, home }) {
  const full = html`<main class="bd-khung">
  <div class="bd-ban-do" id="ban-do"><p role="status" id="bd-bao">Đang mở bản đồ</p></div>
  <div class="bd-tren" data-tren-ban-do>
    <div class="bd-o-tim">
      <img src="/icon.svg?v=${version}" alt="" width="30" height="30">
      <input type="search" autocomplete="off" enterkeyhint="search" placeholder="Tìm homestay, chỗ chơi" aria-label="Tìm chỗ chơi, tên homestay, khu hoặc mã như Home 001" data-tim>
      <button type="button" data-xoa hidden aria-label="Xoá chữ đang tìm">${icon(MAP_ICONS.xoa)}</button>
    </div>
    <div class="bd-kq" data-kq hidden><p class="ghi" role="status" data-tim-bao></p><ul data-tim-ra></ul></div>
    <div class="bd-loc" role="group" aria-label="Lọc chỗ ở">
      <select data-loc="gan" aria-label="Gần chỗ chơi nào"><option value="">Gần chỗ chơi</option>${sights.map((sight) => html`<option value="${sight.id}">Gần ${sight.name}</option>`)}</select>
      <select data-loc="loai" aria-label="Loại chỗ ở"><option value="">Loại chỗ ở</option>${STAY_KINDS.map((kind) => html`<option>${kind}</option>`)}</select>
      <select data-loc="gia" aria-label="Giá một đêm" hidden><option value="">Giá</option>${PRICE_BANDS.map(([value, label]) => html`<option value="${value}">${label}</option>`)}</select>
      <button type="button" data-chi-luu aria-pressed="false" hidden>Đã lưu</button>
    </div>
  </div>
  <button type="button" class="bd-lop" data-lop data-tren-ban-do hidden><span>Vệ tinh 3D</span></button>
  <section class="bd-tam" aria-label="Thông tin" data-tam>
    <button type="button" class="bd-tay" data-tay aria-expanded="false" aria-label="Kéo bảng thông tin lên"></button>
    <div class="bd-trong">
    <div data-the="tat-ca">
      <h1 tabindex="-1" data-dem-cho>Homestay, khách sạn Ninh Bình</h1>
      <p class="bd-goi" data-dem-ta>Kéo bản đồ tới khu bạn thích</p>
      <ul class="bd-diem-ngang" aria-label="Chỗ chơi">${sights.map((sight) => html`<li><a href="${sightPath(sight)}" target="_top" data-bay="${sight.id}">${sightImg(sight)}${sight.name}</a></li>`)}</ul>
      ${settings.zalo && html`<p class="bd-doan"><a href="${GROUP_PATH}" target="_top"><b>Đi từ ${MIN_GROUP} người?</b> Gửi một yêu cầu, web tìm chỗ đủ phòng</a></p>`}
      <ul class="bd-ds" data-ds>${rooms.map((room) => html`<li><a href="${room.url}" target="_top" data-chon="${room.id}">${roomThumb(room)}<span><b>${room.name}</b><small>Gần ${headlineSight(room).name}</small>${price(room)}</span></a></li>`)}</ul>
      <button type="button" class="bd-phu bd-them" data-them hidden>Xem thêm</button>
      <p class="ghi"><a href="${STAYS_PATH}" target="_top">Danh sách mọi chỗ ở theo khu</a></p>
    </div>
    ${rooms.map((room) => mapRoomCard({ room, settings, publicUrl }))}
    ${sights.map((sight) => sightCard({ sight }))}
    <article data-the="cho" hidden>
      <div class="bd-dau"><h2 tabindex="-1" data-cho-ten></h2>${saveButton}${closeCard}</div>
      <p class="bd-ta" data-cho-khu></p>
      <p class="gia" data-cho-gia></p>
      <p class="bd-nut">${settings.zalo && html`<a class="nut" href="${STAYS_PATH}" target="_top" data-hoi-cho>Hỏi phòng</a>`}${zaloButton(settings, 'Nhắn Zalo', 'Chào bạn, mình muốn hỏi phòng ở Ninh Bình.')}${directionLink()}<a class="bd-phu" href="${STAYS_PATH}" target="_top" data-xem-cho>Xem trang</a></p>
      <ul class="bd-anh" tabindex="0" aria-label="Ảnh chỗ ở" data-cho-anh hidden></ul>
      <button type="button" class="bd-phu bd-xem-anh" data-xem-anh hidden>Xem cả bộ ảnh</button>
      <h3>Từ đây đi chơi</h3>
      <ul class="bd-km" data-km></ul>
      <details class="bd-hoi"><summary>Về giá, ảnh và vị trí</summary><p class="ghi" data-cho-ghi></p></details>
    </article>
    </div>
  </section>
</main>
${tabs(settings, '/')}`;
  return mapLayout({
    title: home ? `${settings.siteName}: bản đồ homestay, khách sạn Ninh Bình` : `Bản đồ Ninh Bình, ${settings.siteName}`, version, full,
    head: home && searchTags({
      settings, publicUrl, path: '/', title: `${settings.siteName}: bản đồ homestay, khách sạn Ninh Bình`,
      description: 'Tìm homestay, khách sạn quanh Tràng An, Tam Cốc, Hang Múa ngay trên bản đồ: xem vị trí, ảnh, đường tới chỗ chơi rồi nhắn Zalo hỏi phòng.',
      image: rooms[0]?.photos[0]?.file,
      data: jsonLd(publicUrl, ...siteData({ settings, publicUrl }), roomList(publicUrl, 'Phòng ở Ninh Bình', real(rooms))),
    }),
    data: {
      roomIcon: ROOM_ICON, selected: rooms.some((room) => room.id === selected) ? selected : null, stay, tiles: maps.tiles,
      near: sights.some(({ id }) => id === near) ? near : null,
      sights: sights.map((sight) => mapSight(sight)), rooms: rooms.map(mapRoom),
    },
  });
}

export function overviewMapPage({ rooms, sights, selected, stay, near, home, settings, publicUrl, version, nonce, maps }) {
  if (!nonce) return freeMapPage({ rooms, sights, selected, stay, near, home, settings, publicUrl, version, maps });
  const body = html`
    <div data-danh-sach>
      ${rooms.length ? html`<h1>Bấm vào một phòng</h1>
      <p>Bạn sẽ thấy ảnh và khoảng cách từ phòng đó tới từng điểm du lịch.</p>` : html`<h1>Các điểm du lịch Ninh Bình</h1>
      <p>Chưa có phòng nào được đăng.</p>`}
      <ul class="bd-phong">${rooms.map((room) => html`<li><button type="button" data-chon="${room.id}">
        ${room.photos[0] ? html`<img src="/anh/${room.photos[0].small ?? room.photos[0].file}" alt="" width="64" height="64" loading="lazy">` : html`<span></span>`}
        <span><b>${room.name}</b>${price(room)}</span></button></li>`)}</ul>
    </div>
    ${rooms.map((room) => html`<article data-phong="${room.id}" hidden>
      <button type="button" class="bd-ve" data-ve>Xem tất cả phòng</button>
      <h1 tabindex="-1">${room.name}</h1>
      <p>${price(room)}</p>
      ${room.types.length > 0 && html`<p>${room.types.join(', ')}</p>`}
      ${sampleNote(room)}
      ${room.photos.length > 0 && html`<ul class="bd-anh" tabindex="0" aria-label="Ảnh ${room.name}">${room.photos.map((photo, i) => html`<li><img src="/anh/${photo.small ?? photo.file}" alt="${room.name}, ảnh ${i + 1}" width="320" height="240" loading="lazy"></li>`)}</ul>`}
      <h2>Khoảng cách gần đúng</h2>
      <ol class="bd-km">${room.sights.map((sight) => html`<li><span>${sight.name}</span><b>${distance(sight.km)}${sight.ride && `, ${sight.ride} phút`}</b></li>`)}</ol>
      <p class="ghi">${room.byRoad ? 'Theo đường đi xe máy, là ước tính.' : 'Tính theo đường chim bay.'}</p>
      <p class="bd-nut"><a class="nut" href="${room.url}" target="_top">Xem phòng</a>${zaloButton(settings, 'Chép tin và mở Zalo', tripMessage({ trip: { plan: null }, room, publicUrl }))}</p>
    </article>`)}`;
  return mapLayout({
    title: `Bản đồ phòng, ${settings.siteName}`, version, nonce, body,
    data: {
      kind: 'ban-do-3d',
      roomIcon: ROOM_ICON,
      selected: rooms.some((room) => room.id === selected) ? selected : null,
      sights: sights.map((sight) => mapSight(sight)),
      rooms: rooms.map((room) => ({
        ...mapRoom(room),
        sights: room.sights.map((sight) => ({ id: sight.id, km: sight.km, label: distance(sight.km) })),
      })),
    },
  });
}

export function roomMapPage({ room, settings, version, nonce, maps }) {
  const { place } = room;
  const body = html`
    <h1>${room.name}</h1>
    <p>${maps.routes ? 'Bấm một điểm để xem đường đi.' : 'Khoảng cách theo đường chim bay.'}</p>
    <div class="bd-duong" id="duong" role="status"></div>
    <ol class="bd-diem">${room.sights.map((sight) => html`<li><button type="button" data-diem="${sight.id}"><span>${sight.name}</span><b>${distance(sight.km)}</b></button></li>`)}</ol>
    <p class="bd-giau">Nhắn Zalo để hỏi phòng và đường vào</p>
    <p class="bd-nut">${zaloButton(settings, 'Nhắn Zalo hỏi phòng')}<a class="bd-3d" href="/ban-do?phong=${room.id}">Xem địa hình 3D</a></p>`;
  return mapLayout({
    title: `${room.name} trên bản đồ`, version, nonce, body,
    data: {
      kind: 'ban-do',
      routes: maps.routes,
      room: { id: room.id, name: room.name, place, photo: room.photos[0] ? room.photos[0].small ?? room.photos[0].file : null },
      sights: room.sights.map((sight) => mapSight(sight, place)),
    },
  });
}

export function messagePage({ settings, heading, text, ...page }) {
  return layout({
    ...page, settings, path: '/', noindex: true, title: heading, description: text,
    body: html`<section class="tranh-dau"><img src="/tranh/van-long.svg" alt="" width="640" height="400"><div><h1>${heading}</h1><p class="hoi-chu">${text}</p><a class="nut" href="/">Xem các phòng</a></div></section>`,
  });
}

export function adminPage({ version }) {
  return html`<!doctype html>
<html lang="vi">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="robots" content="noindex">
<title>Quản trị phòng</title>
<link rel="manifest" href="/quan-tri.json?v=${version}">
<link rel="icon" href="/icon.svg?v=${version}" type="image/svg+xml">
<link rel="apple-touch-icon" href="/logo-180.png?v=${version}">
<link rel="stylesheet" href="/style.css?v=${version}">
<link rel="stylesheet" href="/admin.css?v=${version}">
<script src="/admin.js?v=${version}" type="module"></script>
</head>
<body class="qt"><noscript>Trang quản trị cần bật JavaScript.</noscript></body>
</html>`.toString();
}
