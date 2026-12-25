// HTML trang chủ, trang phòng và lịch trình. Chỉ nhận dữ liệu đã qua toPublic() trong store.js.
import { html, jsonForHtml } from './html.js';
import { PLAN_MAX, PLAN_MIN, planDay } from './geo.js';
import { breadcrumb, distance, jsonLd, money, real, roomData, roomDescription, roomList, siteData } from './seo.js';

const ICONS = {
  nui: html`<path d="M3 19 9.5 7l4 7 2-3.5L21 19Z"/>`,
  thuyen: html`<path d="M3 14h18c-1.4 3-3.6 4.5-6 4.5H9C6.6 18.5 4.4 17 3 14Zm9-9v9m0-8 5 6h-5"/>`,
  den: html`<path d="M3 10c4-.6 7-2.3 9-5 2 2.7 5 4.4 9 5M6 10v9m12-9v9M4 19h16M10 19v-5h4v5"/>`,
};

const clock = (minutes) => `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')}`;
const duration = (minutes) => [
  minutes >= 60 && `${Math.floor(minutes / 60)} giờ`,
  minutes % 60 > 0 && `${minutes % 60} phút`,
].filter(Boolean).join(' ');

const price = (room) => (room.price
  ? html`<span class="gia"><b>${money(room.price)}</b> một đêm</span>`
  : html`<span class="gia">Hỏi giá qua Zalo</span>`);

function picture(photo, alt, { sizes, eager = false } = {}) {
  const srcset = photo.small
    ? `/anh/${photo.small} ${photo.smallWidth}w, /anh/${photo.file} ${photo.width}w` : null;
  return html`<img src="/anh/${photo.file}" ${srcset && html`srcset="${srcset}" sizes="${sizes}"`}
    width="${photo.width}" height="${photo.height}" alt="${alt}" ${eager ? html`fetchpriority="high"` : html`loading="lazy"`} decoding="async">`;
}

const zaloUrl = (settings) => (settings.zalo ? `https://zalo.me/${settings.zalo}` : null);
export const zaloButton = (settings, label, extra = '') => zaloUrl(settings)
  && html`<a class="zalo ${extra}" href="${zaloUrl(settings)}" target="_blank" rel="noopener">${label}</a>`;

export function layout({ settings, title, description, image, path, publicUrl, version, body, bar, data, noindex, sights = [] }) {
  return html`<!doctype html>
<html lang="vi">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
<meta name="description" content="${description}">
<meta name="theme-color" content="#0f2f2c">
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
<link rel="icon" href="/icon.svg" type="image/svg+xml">
<link rel="preload" href="/fonts/phudu-vietnamese-800-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/style.css?v=${version}">
<script src="/site.js?v=${version}" defer></script>
${data}
</head>
<body${bar && html` class="co-thanh"`}>
<a class="bo-qua" href="#noi-dung">Tới nội dung chính</a>
<header class="dau">
  <a class="ten-web" href="/">${settings.siteName}</a>
  ${zaloButton(settings, 'Nhắn Zalo')}
</header>
<main id="noi-dung">${body}</main>
<footer class="cuoi">
  <p class="ten-web">${settings.siteName}</p>
  <p>Phòng ở Ninh Bình, hỏi và đặt qua Zalo${settings.zalo && ` ${settings.zalo}`}.</p>
  <nav class="cuoi-lk" aria-label="Đi chơi Ninh Bình">
    <a href="/lich-trinh">Lịch trình 1, 2 và 3 ngày</a>
    ${sights.map((sight) => html`<a href="/di-choi/${sight.id}">${sight.name}</a>`)}
    <a href="/cam-nang">Nên ở khu nào khi đi Ninh Bình</a>
  </nav>
</footer>
${bar}
</body>
</html>`.toString();
}

const sampleNote = (room) => room.sample && html`<span class="mau">Phòng mẫu, ảnh minh hoạ</span>`;

export function roomCard(room, chosen, lead) {
  const near = chosen ? room.sights.find((sight) => sight.id === chosen.id) : room.sights[0];
  const [cover, ...others] = room.photos;
  const facts = [room.area, room.guests && `${room.guests} khách`, room.beds].filter(Boolean).join(', ');
  return html`<li class="phong${lead && ' phong-dau'}"><a href="${room.url}">
    <div class="phong-anh">
      ${cover ? picture(cover, `Ảnh ${room.name}`, { sizes: lead ? '(min-width: 60rem) 60vw, 100vw' : '(min-width: 60rem) 46vw, 100vw', eager: lead }) : html`<span class="chua-anh">Chưa có ảnh</span>`}
      ${lead && others.length > 1 && html`<span class="phong-anh-phu">${others.slice(0, 2).map((photo) => picture(photo, '', { sizes: '22vw' }))}</span>`}
    </div>
    <div class="phong-chu">
      <p class="phong-gan"><b>${distance(room.place, near.km)}</b> tới ${near.name}</p>
      <h2>${room.name}</h2>
      <p>${facts}</p>
      <p>${price(room)}</p>
      ${sampleNote(room)}
    </div>
  </a></li>`;
}

// Khung mời mở bản đồ. site.js đổi khung này thành bản đồ khi khách bấm, nên chưa bấm thì chưa tốn lượt.
// Bản đồ miễn phí hiện ngay trong trang. Bản đồ Google đợi khách bấm nút, để không tốn lượt.
const mapFrame = ({ src, full = src, title, text, button, free }) => (free ? html`<div class="khung-bd dang-mo">
    <iframe src="${src}" title="${title}" allow="fullscreen" loading="lazy"></iframe>
  </div>
  <a class="toan-man" href="${full}" target="_blank">Mở bản đồ toàn màn hình</a>` : html`<div class="khung-bd" data-khung>
    <p class="khung-bd-ten">${title}</p>
    <p>${text}</p>
    <a class="nut" href="${src}" data-mo="${title}">${button}</a>
  </div>`);

export function homePage({ rooms, sights, near, settings, ...page }) {
  const chosen = sights.find((sight) => sight.id === near) ?? null;
  const kmTo = (room) => room.sights.find((sight) => sight.id === chosen.id).km;
  const list = chosen ? [...rooms].sort((a, b) => kmTo(a) - kmTo(b)) : rooms;
  const body = html`
<section class="hoi" aria-labelledby="hoi">
  <h1 id="hoi">Bạn muốn ngủ gần đâu?</h1>
  <nav class="diem" aria-label="Chọn điểm du lịch">
    ${sights.map((sight) => html`<a href="${sight === chosen ? '/' : `/?gan=${sight.id}`}" ${sight === chosen && html`aria-current="true"`}>${sight.name}</a>`)}
  </nav>
  <p class="hoi-chu" role="status">${chosen
    ? `Đang xếp phòng gần ${chosen.name} lên trước. Khoảng cách tính theo đường chim bay.`
    : 'Chọn một điểm, phòng gần nhất sẽ lên đầu.'}</p>
</section>
${(page.maps.free || list.length > 0) && html`<section class="bd-muc">${mapFrame({
    free: page.maps.free,
    src: chosen && page.maps.free ? `/ban-do?gan=${chosen.id}` : '/ban-do', title: 'Các phòng trên địa hình Ninh Bình',
    text: 'Bấm vào một phòng để xem ảnh và khoảng cách tới từng điểm du lịch.', button: 'Mở bản đồ 3D',
  })}</section>`}
${list.length
    ? html`<ul class="ds-phong">${list.map((room, i) => roomCard(room, chosen, i === 0))}</ul>`
    : html`<p class="trong">Chưa có phòng nào được đăng. ${zaloButton(settings, 'Hỏi phòng qua Zalo')}</p>`}
<section class="bai bai-ngan">
  <h2>Đi chơi Ninh Bình mấy ngày?</h2>
  <p>Một ngày đủ cho Hang Múa, Tràng An và Cố đô Hoa Lư. Hai ngày thì thêm Tam Cốc, Bích Động và Tuyệt Tình Cốc. <a href="/lich-trinh">Xem lịch trình 1, 2 và 3 ngày</a> hoặc <a href="/cam-nang">so sánh nên ở khu nào</a>.</p>
</section>`;
  return layout({
    ...page, settings, sights, body, path: '/',
    title: `${settings.siteName}: đi chơi Tràng An, Tam Cốc và chọn homestay`,
    description: 'Chọn điểm muốn đi chơi ở Ninh Bình, xem lịch trình, giá vé và homestay gần Tràng An, Tam Cốc, Hang Múa, rồi nhắn Zalo để đặt phòng.',
    image: list[0]?.photos[0]?.file,
    data: jsonLd(page.publicUrl, ...siteData({ settings, publicUrl: page.publicUrl }),
      roomList(page.publicUrl, 'Phòng ở Ninh Bình', real(rooms))),
  });
}

const sightPicture = (sight) => (sight.photo
  ? html`<img class="tron" src="/anh/${sight.photo}" alt="" width="96" height="96" loading="lazy">`
  : html`<span class="tron"><svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[sight.icon]}</svg></span>`);

// Khoảng trống giữa hai điểm tỉ lệ với số km chênh nhau, chia thành 9 mức trong style.css.
function ruler(room) {
  const cover = room.photos[0];
  let previous = 0;
  return html`<ol class="thuoc">
    <li class="thuoc-phong">${cover ? html`<img class="tron" src="/anh/${cover.small ?? cover.file}" alt="" width="112" height="112">` : html`<span class="tron"></span>`}
      <div><h3>${room.name}</h3><p>${room.place.exact ? 'Bạn ở đây' : 'Bạn ở quanh khu vực này'}</p></div></li>
    ${room.sights.map((sight, i) => {
      const gap = Math.min(8, Math.round((sight.km - previous) * 3));
      previous = sight.km;
      return html`<li class="cach-${gap}${i === 0 && ' gan-nhat'}">${sightPicture(sight)}
        <div><h3>${sight.name}</h3><p>${sight.blurb}</p></div>
        <span class="thuoc-km">${distance(room.place, sight.km)}</span></li>`;
    })}
  </ol>`;
}

export function planFragment({ room, chosen, settings, publicUrl }) {
  if (chosen.length < PLAN_MIN || chosen.length > PLAN_MAX) {
    return html`<p class="nhac">Hãy chọn từ ${PLAN_MIN} đến ${PLAN_MAX} điểm.</p>`;
  }
  const plan = planDay(room.place, chosen);
  const names = plan.steps.filter((step) => step.type === 'sight').map((step) => step.sight.name);
  const message = [
    `Chào bạn, mình muốn hỏi ${room.name}.`,
    publicUrl && `${publicUrl}${room.url}`,
    `Mình dự định đi trong ngày: ${names.map((name, i) => `${i + 1}. ${name}`).join(', ')}.`,
    'Phòng còn trống ngày nào ạ?',
  ].filter(Boolean).join('\n');
  return html`<ol class="ngay">
      <li><time>7:30</time><div><h3>Rời phòng</h3></div></li>
      ${plan.steps.map((step) => (step.type === 'lunch'
        ? html`<li class="ngay-nghi"><time>${clock(step.at)}</time><div><h3>Nghỉ trưa</h3></div></li>`
        : html`<li><time>${clock(step.at)}</time><div><h3>${step.sight.name}</h3>
            <p>Đi khoảng ${duration(step.ride)}, chơi khoảng ${duration(step.sight.minutes)}</p></div></li>`))}
      <li><time>${clock(plan.back)}</time><div><h3>Về tới phòng</h3></div></li>
    </ol>
    ${plan.tooLong && html`<p class="nhac">Lịch này hơi dày cho một ngày. Bớt một điểm sẽ thoải mái hơn.</p>`}
    <p class="ghi">Giờ giấc là ước tính, chưa phải đường đi thật.</p>
    <label class="tin">Tin nhắn hỏi phòng<textarea readonly rows="5">${message}</textarea></label>
    <div class="tin-nut">
      <button type="button" data-chep>Sao chép tin nhắn</button>
      ${zaloButton(settings, 'Mở Zalo để dán')}
      <span role="status" data-chep-xong></span>
    </div>`;
}

export function roomPage({ room, chosen, settings, ...page }) {
  const { place, photos } = room;
  const facts = [['Khu vực', room.area], ['Số khách', room.guests && `Tối đa ${room.guests}`], ['Giường', room.beds]]
    .filter(([, value]) => value);
  const picked = new Set(chosen.map((sight) => sight.id));
  const directions = place.exact
    && `https://www.google.com/maps/dir/?api=1&destination=${place.lat},${place.lng}`;
  const body = html`
<section class="xem-anh" aria-label="Ảnh phòng">
  ${photos.length
    ? html`<ul class="anh-ds" data-anh>${photos.map((photo, i) => html`<li><a href="/anh/${photo.file}">${picture(photo, `${room.name}, ảnh ${i + 1} trên ${photos.length}`, { sizes: i ? '(min-width: 60rem) 30vw, 88vw' : '(min-width: 60rem) 62vw, 88vw', eager: i === 0 })}</a></li>`)}</ul>
      ${photos.length > 4 && html`<a class="xem-het" href="/anh/${photos[4].file}" data-xem-het>Xem cả ${photos.length} ảnh</a>`}`
    : html`<p class="trong">Phòng này chưa có ảnh. Nhắn Zalo để xin ảnh nhé.</p>`}
</section>
<div class="chi-tiet">
  <div class="chi-tiet-chinh">
    <h1>${room.name}</h1>
    ${sampleNote(room)}
    <dl class="so-lieu">${facts.map(([label, value]) => html`<div><dt>${label}</dt><dd>${value}</dd></div>`)}</dl>
    ${room.description && html`<div class="mo-ta">${room.description.split(/\n+/).map((line) => html`<p>${line}</p>`)}</div>`}
    ${room.amenities.length > 0 && html`<h2>Trong phòng có</h2><ul class="tien-nghi">${room.amenities.map((item) => html`<li>${item}</li>`)}</ul>`}
  </div>
  <aside class="hoi-phong">
    <p>${price(room)}</p>
    ${zaloButton(settings, 'Nhắn Zalo hỏi phòng')}
    <p>${place.exact ? room.address : 'Nhắn Zalo để nhận địa chỉ chính xác'}</p>
  </aside>
</div>
<section class="vi-tri" id="vi-tri" aria-labelledby="vi-tri-ten">
  <div class="vi-tri-hai">
  <div class="vi-tri-dau">
    <h2 id="vi-tri-ten">Phòng gần những đâu</h2>
    <p>Khoảng cách theo đường chim bay. ${!place.exact && 'Vị trí phòng được làm tròn nên con số là gần đúng.'}</p>
    ${place.exact
      ? html`<a class="nut" href="${directions}" target="_blank" rel="noopener">Mở Google Maps chỉ đường</a>`
      : html`<p class="giau">Nhắn Zalo để nhận địa chỉ chính xác</p>`}
    ${page.maps.free && mapFrame({
      free: true, src: `/ban-do?phong=${room.id}&gon=1`, full: `/ban-do?phong=${room.id}`,
      title: `${room.name} trên địa hình Ninh Bình`,
    })}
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
<section class="lich" id="lich-trinh" aria-labelledby="lich-ten">
  <div>
    <h2 id="lich-ten">Một ngày từ phòng này</h2>
    <p>Chọn ${PLAN_MIN} đến ${PLAN_MAX} điểm. Web xếp thứ tự đi cho gọn đường và soạn sẵn tin nhắn Zalo.</p>
    <form method="get" action="${room.url}#lich-trinh" data-lich="${room.url}/lich-trinh" data-toi-da="${PLAN_MAX}">
      <fieldset><legend class="an">Điểm muốn đi</legend>
        ${room.sights.map((sight) => html`<label><input type="checkbox" name="diem" value="${sight.id}" ${picked.has(sight.id) && html`checked`}><span>${sight.name}</span></label>`)}
      </fieldset>
      <button class="nut">Xếp lịch</button>
    </form>
  </div>
  <div class="lich-ket-qua" data-ket-qua aria-live="polite">${chosen.length > 0 && planFragment({ room, chosen, settings, publicUrl: page.publicUrl })}</div>
</section>
<dialog class="phong-to" aria-label="Ảnh phóng to">
  <img alt="">
  <div><button type="button" data-lui>Ảnh trước</button><span data-dem></span><button type="button" data-toi>Ảnh sau</button><button type="button" data-dong>Đóng</button></div>
</dialog>`;
  const nearest = room.sights[0];
  return layout({
    ...page, settings, sights: room.sights, body, path: room.url, noindex: room.sample,
    title: `${room.name}, cách ${nearest.name} ${distance(place, nearest.km)}`,
    description: roomDescription(room),
    data: !room.sample && jsonLd(page.publicUrl, breadcrumb(page.publicUrl, [room.name, room.url]),
      roomData({ room, settings, publicUrl: page.publicUrl })),
    image: photos[0]?.file,
    bar: settings.zalo && html`<div class="thanh">${price(room)}${zaloButton(settings, 'Nhắn Zalo')}</div>`,
  });
}

// Google tìm nonce cho kiểu chữ của họ trong thẻ <style nonce> đầu tiên, nên cần một thẻ <style> trống.
// Chỉ bản đồ Google cần nonce trong CSP.
const sign = (nonce) => nonce && html` nonce="${nonce}"`;

const mapLayout = ({ title, version, nonce, body, data, only }) => html`<!doctype html>
<html lang="vi">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>${title}</title>
<link rel="icon" href="/icon.svg" type="image/svg+xml">
<link rel="stylesheet" href="/style.css?v=${version}"${sign(nonce)}>
${!nonce && html`<link rel="stylesheet" href="/maplibre/maplibre-gl.css?v=${version}">`}
<link rel="stylesheet" href="/ban-do.css?v=${version}"${sign(nonce)}>
${nonce && html`<style nonce="${nonce}"></style>`}
<script type="application/json" id="du-lieu"${sign(nonce)}>${jsonForHtml(data)}</script>
<script src="/${nonce ? 'ban-do' : 'dia-hinh'}.js?v=${version}" type="module"${sign(nonce)}></script>
</head>
<body class="bd">
<main class="${only ? 'bd-mot' : 'bd-hai'}">
  <div class="bd-ban-do" id="ban-do"><p role="status" id="bd-bao">Đang mở bản đồ</p></div>
  ${!only && html`<div class="bd-bang">${body}</div>`}
</main>
</body>
</html>`.toString();

const mapSight = (sight, place) => ({
  id: sight.id, name: sight.name, lat: sight.lat, lng: sight.lng, photo: sight.photo, icon: ICONS[sight.icon].toString(),
  ...(place && { km: sight.km, label: distance(place, sight.km) }),
});

// `only`: chỉ vẽ bản đồ của phòng đang chọn, không kèm bảng, vì trang phòng đã có đủ thông tin.
export function overviewMapPage({ rooms: all, sights, selected, near, only, settings, version, nonce }) {
  const chosen = all.find((room) => room.id === selected);
  const compact = Boolean(only && chosen);
  const rooms = compact ? [chosen] : all;
  const body = html`
    <div data-danh-sach>
      ${rooms.length ? html`<h1>Bấm vào một phòng</h1>
      <p>Bạn sẽ thấy ảnh và khoảng cách từ phòng đó tới từng điểm du lịch.</p>` : html`<h1>Các điểm du lịch Ninh Bình</h1>
      <p>Bấm một điểm để bay tới đó.</p>
      <ul class="bd-diem">${sights.map((sight) => html`<li><button type="button" data-bay="${sight.id}"><span><b>${sight.name}</b><br>${sight.blurb}</span></button></li>`)}</ul>`}
      <ul class="bd-phong">${rooms.map((room) => html`<li><button type="button" data-chon="${room.id}">
        ${room.photos[0] ? html`<img src="/anh/${room.photos[0].small ?? room.photos[0].file}" alt="" width="64" height="64" loading="lazy">` : html`<span></span>`}
        <span><b>${room.name}</b>${price(room)}</span></button></li>`)}</ul>
      ${!nonce && html`<h2>Tìm chỗ ở khác</h2>
      <p>Mỗi chấm trắng trên bản đồ là một khách sạn hoặc homestay quanh Ninh Bình.</p>
      <label class="bd-tim"><span>Tên chỗ ở</span><input type="search" autocomplete="off" data-tim></label>
      <p class="ghi" role="status" data-tim-bao></p>
      <ul class="bd-diem" data-tim-ra></ul>`}
    </div>
    ${!nonce && html`<article data-cho-o hidden>
      <button type="button" class="bd-ve" data-ve>Quay lại danh sách</button>
      <h1 tabindex="-1"></h1>
      <p data-cho-o-loai></p>
      <p class="ghi">Vị trí gần đúng. Web chưa có ảnh và giá của chỗ này.</p>
      <p class="bd-nut">${zaloButton(settings, 'Nhắn Zalo hỏi chỗ này')}</p>
    </article>`}
    ${rooms.map((room) => html`<article data-phong="${room.id}" hidden>
      <button type="button" class="bd-ve" data-ve>Xem tất cả phòng</button>
      <h1 tabindex="-1">${room.name}</h1>
      <p>${price(room)}</p>
      ${sampleNote(room)}
      ${room.photos.length > 0 && html`<ul class="bd-anh" tabindex="0" aria-label="Ảnh ${room.name}">${room.photos.map((photo, i) => html`<li><img src="/anh/${photo.small ?? photo.file}" alt="${room.name}, ảnh ${i + 1}" width="320" height="240" loading="lazy"></li>`)}</ul>`}
      <h2>${room.place.exact ? 'Khoảng cách từ phòng' : 'Khoảng cách gần đúng'}</h2>
      <ol class="bd-km">${room.sights.map((sight) => html`<li><span>${sight.name}</span><b>${distance(room.place, sight.km)}</b></li>`)}</ol>
      <p class="ghi">Tính theo đường chim bay. ${!room.place.exact && 'Vòng tròn là khu vực quanh phòng.'}</p>
      <p class="bd-nut"><a class="nut" href="${room.url}" target="_top">Xem phòng</a>${zaloButton(settings, 'Nhắn Zalo')}</p>
    </article>`)}`;
  return mapLayout({
    title: `Bản đồ phòng, ${settings.siteName}`, version, nonce, body, only: compact,
    data: {
      kind: 'ban-do-3d',
      selected: chosen?.id ?? null,
      near: sights.some((sight) => sight.id === near) ? near : null,
      sights: sights.map((sight) => mapSight(sight)),
      rooms: rooms.map((room) => ({
        id: room.id, name: room.name, place: room.place, price: room.price ? money(room.price) : 'Hỏi giá',
        photo: room.photos[0] ? room.photos[0].small ?? room.photos[0].file : null,
        sights: room.sights.map((sight) => ({ id: sight.id, km: sight.km, label: distance(room.place, sight.km) })),
      })),
    },
  });
}

export function roomMapPage({ room, settings, version, nonce, maps }) {
  const { place } = room;
  const body = html`
    <h1>${room.name}</h1>
    <p>${maps.routes ? 'Bấm một điểm để xem đường đi.' : 'Khoảng cách theo đường chim bay.'} ${!place.exact && 'Vòng tròn là khu vực quanh phòng, không phải vị trí chính xác.'}</p>
    <div class="bd-duong" id="duong" role="status"></div>
    <ol class="bd-diem">${room.sights.map((sight) => html`<li><button type="button" data-diem="${sight.id}"><span>${sight.name}</span><b>${distance(place, sight.km)}</b></button></li>`)}</ol>
    ${place.exact
      ? html`<p class="bd-nut"><a class="nut" href="https://www.google.com/maps/dir/?api=1&destination=${place.lat},${place.lng}" target="_blank" rel="noopener">Mở Google Maps chỉ đường</a></p>`
      : html`<p class="bd-giau">Nhắn Zalo để nhận địa chỉ chính xác</p>`}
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
    body: html`<section class="hoi"><h1>${heading}</h1><p class="hoi-chu">${text}</p><a class="nut" href="/">Xem các phòng</a></section>`,
  });
}

export function adminPage({ version }) {
  return html`<!doctype html>
<html lang="vi">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>Quản trị phòng</title>
<link rel="icon" href="/icon.svg" type="image/svg+xml">
<link rel="stylesheet" href="/style.css?v=${version}">
<link rel="stylesheet" href="/admin.css?v=${version}">
<script src="/admin.js?v=${version}" type="module"></script>
</head>
<body class="qt"><noscript>Trang quản trị cần bật JavaScript.</noscript></body>
</html>`.toString();
}
