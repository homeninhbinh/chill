// Trang đi chơi cho từng điểm du lịch, trang lịch trình và trang cẩm nang.
import { creditLine, SIGHT_PHOTOS, sightImage, sightImg } from './anh-diem.js';
import { GUIDE, HOUR_SOURCES, PRICE_CHECKED, PRICE_SOURCE, UPDATED, adultPrice, hours, sightPath } from './diem-choi.js';
import { homeName, stayPath } from './cho-o.js';
import { staysNear } from './chuyen-di.js';
import { byGroup } from './geo.js';
import { html } from './html.js';
import { groupLinks, groupPath } from './nhom-cho-o.js';
import { breadcrumb, distance, jsonLd, km, money, real, roomList, shorten, sightData, stayPrice } from './seo.js';
import { dates, t, tr } from './tieng.js';
import { ABOUT_PATH, STAYS_PATH, TRIP_PATH, chatUrl, layout, roomCard, shownPhone, stayTiles, withApp, zaloButton } from './views.js';

const MAX_STAYS = 8;
const MAX_ROOMS = 12;
const MAX_NEAR = 8;
const others = (sight, sights, ride) => sights.filter(({ id }) => id !== sight.id)
  .map((other) => ({ ...other, km: ride(sight, other).km })).sort((a, b) => a.km - b.km);

export const guidePages = (sights, groups = []) => [
  [t`Lịch trình Ninh Bình 1, 2 và 3 ngày`, '/lich-trinh', t`Đi điểm nào trong từng buổi, thời gian mỗi điểm và nên ở đâu cho tiện.`],
  [t`Nên ở khu nào khi đi Ninh Bình`, '/cam-nang', t`So sánh các khu, giá vé tham quan, khoảng cách giữa các điểm và cách đặt phòng.`],
  [t`Homestay, khách sạn ở Ninh Bình`, STAYS_PATH, t`Danh sách tên homestay, khách sạn, resort theo từng khu, kèm khoảng giá của chỗ nào đã có.`],
  ...groups.map((group) => [group.name, groupPath(group), group.fit]),
  ...sights.map((sight) => [t`Đi chơi ${sight.name}`, sightPath(sight), GUIDE[sight.id].about]),
];

const crumbs = (name) => html`<nav class="duong-dan" aria-label="Vị trí trang"><a href="/">Trang chủ</a> <span aria-hidden="true">/</span> <span aria-current="page">${name}</span></nav>`;
const source = () => html`<p class="ghi">Giá tham khảo từ <a href="${PRICE_SOURCE}" target="_blank" rel="noopener">Ban quản lý Quần thể danh thắng Tràng An</a>, kiểm tra ngày ${dates(PRICE_CHECKED)}. Giá có thể đổi, hãy xem lại trước khi đi.</p>`;

const lowerFirst = (text) => text[0].toLowerCase() + text.slice(1);
// Một dòng cho mỗi điểm, đủ nghĩa khi đọc riêng.
export const priceLines = (sights) => sights.map((sight) => {
  const guide = GUIDE[sight.id];
  const child = guide.child ? t`, trẻ em ${money(guide.child)}` : '';
  const ticket = guide.adult ? t`${guide.ticket ? `${lowerFirst(tr(guide.ticket))}, ` : ''}người lớn ${money(guide.adult)}${child}` : guide.adult === 0 ? lowerFirst(tr(guide.free)) : t`chưa có nguồn ghi giá vé`;
  return t`${sight.name}: ${ticket}. ${guide.open} Nên dành khoảng ${hours(sight.minutes)}.`;
});

function ticketLine(sight) {
  const guide = GUIDE[sight.id];
  if (guide.adult === null) return t`Web chưa tìm được nguồn ghi giá vé, hãy hỏi tại nơi.`;
  if (!guide.adult) return `${tr(guide.free)}.`;
  return html`${guide.ticket ?? t`Vé ${sight.name}`}: <b>${money(guide.adult)}</b> một người lớn${guide.child && html`, <b>${money(guide.child)}</b> một trẻ em`}.`;
}

export function sightPage({ sight, sights, rooms, stays = [], groups = [], settings, ...page }) {
  const guide = GUIDE[sight.id];
  const sources = guide.sources ?? (guide.adult ? HOUR_SOURCES : []);
  const near = others(sight, sights, page.ride).slice(0, MAX_NEAR);
  const kmTo = (room) => room.sights.find(({ id }) => id === sight.id).km;
  const list = [...rooms].sort((a, b) => kmTo(a) - kmTo(b)).slice(0, MAX_ROOMS);
  const close = staysNear({ stays, sights: [sight], limit: MAX_STAYS });
  // Chỗ ở gần nhất theo đường xe máy, để trả lời thẳng câu "ở đâu gần".
  const closest = close.map((stay) => ({ ...stay, leg: page.ride(stay, sight) })).sort((a, b) => a.leg.km - b.leg.km).slice(0, 3);
  const heading = t`Đi chơi ${sight.name}`;
  const path = sightPath(sight);
  const body = html`
<section class="tranh-dau">
  ${sightImg(sight, { eager: true, describe: true, sizes: '(min-width: 60rem) 50vw, 100vw' })}
  <div>${crumbs(heading)}
    <h1>${heading}</h1>
    <p class="hoi-chu">${guide.about}</p>
    <dl class="so-lieu"><div><dt>${guide.ticket ?? t`Vé người lớn`}</dt><dd>${adultPrice(sight.id)}</dd></div><div><dt>Nên dành</dt><dd>${hours(sight.minutes)}</dd></div></dl>
    <p class="hai-nut">${page.maps.free && html`<a class="nut" href="/ban-do?gan=${sight.id}">Chỗ ở gần đây</a>`}<a class="nut nut-vien" href="${TRIP_PATH}?diem=${sight.id}&ngay=1#chuyen-di">Thêm vào chuyến đi</a></p>${creditLine(sight)}</div>
</section>
<div class="bai bai-hai">
  <details class="mo-them" open><summary><h2>Giá vé ${sight.name} bao nhiêu?</h2></summary>
    <p>${ticketLine(sight)} ${guide.note}</p>
    ${guide.adult > 0 && source()}
  </details>
  <details class="mo-them" open><summary><h2>${sight.name} mở cửa lúc nào, đi mất bao lâu?</h2></summary>
    <p>${guide.open} Nên dành khoảng ${hours(sight.minutes)}.</p>
    ${!sight.confirmed && html`<p class="ghi">Vị trí trên bản đồ là gần đúng. Hãy hỏi đường trước khi đi.</p>`}
    <p class="ghi">${sources.length > 0 && html`Giờ giấc là gần đúng, theo ${sources.map(([name, url], i) => html`${i > 0 && t` và `}<a href="${url}" target="_blank" rel="noopener">${name}</a>`)}. `}Ngày lễ và mùa mưa có thể khác. Trang cập nhật ngày ${dates(UPDATED)}.</p>
  </details>
  <details class="mo-them"><summary><h2>Đi ${sight.name} cùng điểm nào?</h2></summary>
    <p>${guide.stay}</p>
    <ul class="bang-km">${near.map((other) => html`<li><a href="${sightPath(other)}">${other.name}</a><b>${km(other.km)} km</b></li>`)}</ul>
    <p class="ghi">Số km theo đường đi xe máy. <a href="/lich-trinh">Xem lịch trình 1, 2 và 3 ngày</a>.</p>
  </details>
  ${closest.length > 0 && html`<details class="mo-them"><summary><h2>Nên ở đâu gần ${sight.name}?</h2></summary>
    <p>Trong danh sách của web, gần nhất là ${closest.map((stay, i) => html`${i > 0 && (i === closest.length - 1 ? t` và ` : ', ')}<b>${stay.ten}</b> (${distance(stay.leg.km)}${stay.gia && `, ${stayPrice(stay)}`})`)}. Giá là giá tham khảo một phòng một đêm.</p>
    ${groupLinks(groups.filter((group) => group.sight === sight.id))}
  </details>`}
</div>
<section class="gan-day"><h2>Phòng gần ${sight.name}</h2></section>
${list.length > 0 && html`<ul class="ds-phong">${list.map((room, i) => roomCard(room, sight, i === 0))}</ul>`}
${close.length > 0 && html`<div class="gan-diem">${stayTiles(close, `?diem=${sight.id}&ngay=1`)}</div>`}
${!list.length && !close.length && html`<p class="trong trong-gon">Chưa có phòng nào được đăng. ${zaloButton(settings, t`Hỏi phòng qua Zalo`)}</p>`}`;
  return layout({
    ...page, settings, body, sights, path,
    title: guide.adult ? t`Giá vé ${sight.name} ${money(guide.adult)}, giờ mở cửa và chỗ ở gần`
      : t`${sight.name}: ${guide.adult === 0 ? t`vào miễn phí` : t`đường đi`}, nên đi lúc nào và chỗ ở gần`,
    description: shorten(guide.adult === null ? `${tr(guide.about)} ${tr(guide.stay)}` : priceLines([sight])[0], 160),
    image: page.shareImage(sight),
    data: jsonLd(page.publicUrl, breadcrumb(page.publicUrl, [heading, path]), sightData(page.publicUrl, sight, tr(guide.about)),
      roomList(page.publicUrl, t`Phòng gần ${sight.name}`, real(list))),
  });
}

// Các ngày nối tiếp nhau: lịch 3 ngày là lịch 2 ngày cộng thêm ngày cuối.
const ONE_DAY = { title: 'Đi trong ngày', stops: ['hang-mua', 'trang-an', 'hoa-lu'], why: 'Leo Hang Múa lúc sáng sớm cho mát, đi thuyền Tràng An, rồi thăm Cố đô Hoa Lư trước khi về.' };
const DAYS = [
  { title: 'Ngày 1: phía Tam Cốc', stops: ['hang-mua', 'tam-coc', 'bich-dong'], why: 'Ba điểm này gần nhau, hợp để đi thong thả bằng xe đạp hoặc xe máy.' },
  { title: 'Ngày 2: phía Hoa Lư', stops: ['trang-an', 'hoa-lu', 'tuyet-tinh-coc'], why: 'Đi thuyền Tràng An buổi sáng, chiều thăm Cố đô Hoa Lư và Tuyệt Tình Cốc ở sát nhau.' },
  { title: 'Ngày 3: chùa Bái Đính', stops: ['bai-dinh'], why: 'Đi chùa buổi sáng, chiều nghỉ hoặc quay lại điểm bạn thích.' },
];

// Thêm vào lịch khi còn thời gian.
const MORE = [
  { title: 'Buổi tối: thành phố Hoa Lư', stops: ['quang-truong', 'pho-co-hoa-lu'], why: 'Dạo quảng trường lúc chiều muộn, rồi sang phố cổ ăn tối khi phố lên đèn.' },
  { title: 'Bái Đính và Thung Ui', stops: ['bai-dinh', 'thung-ui'], why: 'Thung Ui mới mở năm 2026 và ở gần chùa Bái Đính, nên thay cho buổi chiều nghỉ của ngày 3.' },
  { title: 'Cúc Phương và khu bảo tồn Gấu', stops: ['cuc-phuong', 'bao-ton-gau'], why: 'Một ngày trong rừng, hợp với gia đình có trẻ em. Mùa bướm thường từ cuối tháng 4 đến hết tháng 5.' },
  { title: 'Vân Long và Tam Chúc', stops: ['van-long', 'tam-chuc'], why: 'Hai điểm ở phía bắc, tiện ghé khi đi từ Hà Nội xuống hoặc trên đường về.' },
  { title: 'Nhà thờ đá Phát Diệm', stops: ['phat-diem'], why: 'Đi nửa ngày về phía Kim Sơn.' },
];

export function tripPage({ sights, settings, ...page }) {
  const day = ({ title, stops, why }) => {
    const places = stops.map((id) => sights.find((sight) => sight.id === id));
    const total = places.reduce((sum, sight) => sum + sight.minutes, 0);
    return html`<div class="chang"><h3>${title}</h3><ul class="chang-anh">${places.map((sight) => html`<li>${sightImg(sight)}</li>`)}</ul><p>${why} Riêng thời gian chơi khoảng ${hours(total)}, chưa tính đi lại và ăn trưa.</p>
    <ol class="bang-km">${places.map((sight, i) => html`<li><span><a href="${sightPath(sight)}">${sight.name}</a>, khoảng ${hours(sight.minutes)}${i > 0 && html`<br><small>cách ${places[i - 1].name} ${km(page.ride(places[i - 1], sight).km)} km</small>`}</span><b>${stops.includes(GUIDE[sight.id].sharedWith) ? t`Chung vé Tam Cốc` : adultPrice(sight.id)}</b></li>`)}</ol></div>`;
  };
  const onMap = (days) => {
    const query = new URLSearchParams(days.flatMap(({ stops }) => stops.map((id) => ['diem', id])));
    query.set('ngay', days.length);
    return html`<p class="lich-o"><a class="nut" href="/?${query}#chuyen-di">Xem chuyến này trên bản đồ</a></p>`;
  };
  const heading = t`Lịch trình Ninh Bình 1, 2 và 3 ngày`;
  const body = html`
<section class="tranh-dau">
  <img src="/tranh/tam-coc.svg" alt="" width="640" height="400" fetchpriority="high">
  <div>${crumbs(t`Lịch trình`)}
  <h1>${heading}</h1>
  <p class="hoi-chu">Có một ngày thì đi Hang Múa, Tràng An và Cố đô Hoa Lư. Có hai ngày thì thêm Tam Cốc, Bích Động và Tuyệt Tình Cốc. Có ba ngày thì thêm chùa Bái Đính.</p></div>
</section>
<div class="bai bai-lich">
  <section><h2>Ninh Bình 1 ngày</h2>${day(ONE_DAY)}${onMap([ONE_DAY])}</section>
  <section><h2>Ninh Bình 2 ngày 1 đêm</h2><div class="cac-chang">${DAYS.slice(0, 2).map(day)}</div>
    <p class="lich-o">Nên ở quanh Tam Cốc hoặc Tràng An, để cả hai ngày đều không phải đi xa.</p>${onMap(DAYS.slice(0, 2))}</section>
  <section><h2>Ninh Bình 3 ngày 2 đêm</h2><p>Hai ngày đầu như lịch 2 ngày 1 đêm, rồi thêm một ngày.</p>${day(DAYS[2])}
    <p class="lich-o">Nên ở quanh Tràng An, vì khu này nằm giữa các điểm.</p>${onMap(DAYS)}</section>
  <section class="them-chang"><h2>Buổi tối và những chỗ xa hơn</h2><p>Còn thời gian thì thêm một trong các chặng này.</p>
    <div class="cac-chang">${MORE.map((trip) => html`<div>${day(trip)}${onMap([trip])}</div>`)}</div></section>
  <section><h2>Chọn phòng cho chuyến đi</h2>
    <p>Mỗi trang phòng có khoảng cách tới từng điểm và mục xếp lịch một ngày từ chính phòng đó. <a href="/">Xem các phòng</a> hoặc <a href="/cam-nang">so sánh các khu ở</a>.</p>
    <p class="lich-o">${zaloButton(settings, t`Hỏi phòng qua Zalo`)}</p>
    <p class="ghi">Số tiền là giá vé một người lớn. Bái Đính là vé xe điện khứ hồi. Số km theo đường đi xe máy, thời gian chơi là gợi ý.</p>
    ${source()}</section>
</div>`;
  return layout({
    ...page, settings, body, sights, path: '/lich-trinh',
    title: t`${heading}: đi đâu, ở đâu`,
    image: page.shareImage(sights.find(({ id }) => id === 'tam-coc')),
    description: t`Lịch trình đi chơi Ninh Bình 1 ngày, 2 ngày 1 đêm và 3 ngày 2 đêm: điểm từng buổi, thời gian, giá vé và nên ở khu nào cho tiện.`,
    data: jsonLd(page.publicUrl, breadcrumb(page.publicUrl, [t`Lịch trình`, '/lich-trinh'])),
  });
}

export function guidePage({ sights, groups = [], settings, ...page }) {
  const heading = t`Nên ở khu nào khi đi Ninh Bình?`;
  const central = sights.filter(({ group }) => group === 'gan');
  const link = (id) => html`<a href="/di-choi/${id}">${sights.find((sight) => sight.id === id).name}</a>`;
  const zalo = settings.zalo && html`${withApp(settings, 'Zalo')} <a href="${chatUrl(settings)}" target="_blank" rel="noopener">${shownPhone(settings)}</a>`;
  const body = html`
<section class="tranh-dau">
  <img src="/tranh/home-1.svg" alt="" width="640" height="400" fetchpriority="high">
  <div>${crumbs(t`Cẩm nang`)}
  <h1>${heading}</h1>
  <p class="hoi-chu">Đi lần đầu và muốn thăm nhiều điểm thì nên ở quanh Tràng An, vì khu này nằm giữa. Thích đồng lúa và đi xe đạp thì ở quanh Tam Cốc. Thích di tích và chùa thì ở gần Cố đô Hoa Lư. Thích đi dạo buổi tối thì ở trong thành phố.</p></div>
</section>
<div class="bai">
  <section>
    <h2>So sánh bốn khu ở</h2>
    <ul class="bon-khu">
      <li><img src="/tranh/tam-coc.svg" alt="" width="640" height="400" loading="lazy"><div><h3>Quanh Tam Cốc, Hang Múa, Bích Động</h3>
        <p>Ba điểm ${link('tam-coc')}, ${link('hang-mua')} và ${link('bich-dong')} ở gần nhau nhất. Hợp với khách ở một đêm, muốn ngắm đồng lúa và leo núi.</p></div></li>
      <li><img src="/tranh/trang-an.svg" alt="" width="640" height="400" loading="lazy"><div><h3>Quanh Tràng An</h3>
        <p>${link('trang-an')} nằm giữa phía Tam Cốc và phía Hoa Lư. Hợp với khách ở hai đêm và muốn đi cả hai phía.</p></div></li>
      <li><img src="/tranh/hoa-lu.svg" alt="" width="640" height="400" loading="lazy"><div><h3>Quanh Cố đô Hoa Lư và Tuyệt Tình Cốc</h3>
        <p>${link('hoa-lu')} và ${link('tuyet-tinh-coc')} ở sát nhau, và gần ${link('bai-dinh')} hơn các khu khác. Hợp với khách thích lịch sử và đi chùa.</p></div></li>
      <li><img src="/tranh/pho-co-hoa-lu.svg" alt="" width="640" height="400" loading="lazy"><div><h3>Trong thành phố</h3>
        <p>Gần ${link('pho-co-hoa-lu')}, ${link('quang-truong')} và ${link('go-ninh-binh')}. Hợp với khách thích buổi tối có chỗ đi dạo, ăn uống và mua đồ.</p></div></li>
    </ul>
    ${groups.length > 0 && html`<h3>Xem chỗ ở theo nhu cầu</h3>${groupLinks(groups)}`}
  </section>
  <section>
    <h2>Giá vé tham quan</h2>
    <div class="cuon" tabindex="0" role="region" aria-label="Bảng giá vé"><table>
      <thead><tr><th scope="col">Điểm</th><th scope="col">Người lớn</th><th scope="col">Trẻ em</th><th scope="col">Nên dành</th></tr></thead>
      ${byGroup(sights).map((group) => html`<tbody><tr><th scope="rowgroup" colspan="4" class="nhom">${group.name}</th></tr>${group.sights.map((sight) => {
        const guide = GUIDE[sight.id];
        return html`<tr><th scope="row"><a href="${sightPath(sight)}">${sight.name}</a>${guide.ticket && html`<br><small>${guide.ticket}</small>`}</th><td>${adultPrice(sight.id)}</td><td>${guide.child ? money(guide.child) : guide.adult === 0 ? t`Miễn phí` : t`Hỏi tại quầy`}</td><td>${hours(sight.minutes)}</td></tr>`;
      })}</tbody>`)}
    </table></div>
    ${source()}
  </section>
  <section>
    <h2>Khoảng cách giữa các điểm</h2>
    <div class="cuon" tabindex="0" role="region" aria-label="Bảng khoảng cách"><table class="bang-cheo">
      <thead><tr><th scope="col">Đơn vị: km</th>${central.map((sight) => html`<th scope="col">${sight.name}</th>`)}</tr></thead>
      <tbody>${central.map((from) => html`<tr><th scope="row">${from.name}</th>${central.map((to) => html`<td>${from === to ? '–' : km(page.ride(from, to).km)}</td>`)}</tr>`)}</tbody>
    </table></div>
    <p class="ghi">Số km theo đường đi xe máy, từ điểm ở hàng tới điểm ở cột. Các điểm khác có số km trong trang riêng của từng điểm.</p>
  </section>
  <section>
    <h2>Hỏi và đặt phòng</h2>
    <h3>Đặt phòng thế nào?</h3>
    <p>Bạn chọn phòng trên web rồi nhắn ${zalo || t`cho web`} để hỏi ngày trống, giá và cách giữ phòng. Bạn cũng có thể để lại số Zalo trong trang của phòng, web hỏi rồi nhắn lại. Web không thu tiền trực tuyến và không có chỗ nhập thẻ.</p>
    <h3>Vì sao phòng không hiện địa chỉ?</h3>
    <p>Web hiện tên và vị trí của mỗi chỗ ở trên bản đồ. Chỗ nào chưa chắc vị trí thì có vòng tròn quanh chấm. Bạn nhắn Zalo để hỏi phòng, web gửi địa chỉ và đường vào.</p>
  </section>
</div>`;
  return layout({
    ...page, settings, body, sights, path: '/cam-nang',
    title: t`Nên ở khu nào khi đi Ninh Bình? Giá vé và khoảng cách`,
    image: page.shareImage(sights.find(({ id }) => id === 'trang-an')),
    description: t`So sánh ở quanh Tràng An, Tam Cốc hay Cố đô Hoa Lư, kèm bảng giá vé tham quan, khoảng cách giữa các điểm và cách đặt phòng.`,
    data: jsonLd(page.publicUrl, breadcrumb(page.publicUrl, [t`Cẩm nang`, '/cam-nang'])),
  });
}

// Giấy phép của ảnh bắt buộc ghi tác giả, giấy phép và việc ảnh đã bị cắt, thu nhỏ. Dưới ảnh không ghi đủ, nên mọi ảnh trong SIGHT_PHOTOS đều phải có mặt ở đây.
export function creditsPage({ sights, settings, ...page }) {
  const used = sights.filter((sight) => SIGHT_PHOTOS[sight.id]);
  const body = html`<div class="bai">${crumbs(t`Nguồn ảnh`)}<h1>Nguồn ảnh các điểm chơi</h1>
<p>Ảnh dưới đây do các tác giả chia sẻ với giấy phép cho dùng lại. Web đã cắt và thu nhỏ ảnh. Ai muốn dùng lại ảnh thì theo đúng giấy phép ghi bên cạnh. Các tranh vẽ là của web.</p>
<ul class="nguon-ds">${used.map((sight) => {
    const credit = SIGHT_PHOTOS[sight.id];
    return html`<li id="${sight.id}"><img src="${sightImage({ ...sight, photo: null }).small}" alt="" width="96" height="60" loading="lazy"><span><b>${sight.name}</b>${credit.author}, <a href="${credit.licenseUrl}" target="_blank" rel="noopener">${credit.license}</a>. <a href="${credit.source}" target="_blank" rel="noopener">Xem ảnh gốc</a></span></li>`;
  })}</ul></div>`;
  return layout({ ...page, settings, sights, body, path: '/nguon-anh', title: t`Nguồn ảnh các điểm chơi`, description: t`Tác giả và giấy phép của ảnh các điểm chơi Ninh Bình trên web.` });
}

// Chủ web là ai và cách giữ tiền an toàn. Chỉ nói điều web thật sự làm, không hứa thay chủ web hay chủ nhà.
export function aboutPage({ sights, settings, ...page }) {
  const { ownerName: name, ownerIntro: intro, ownerPhoto: photo, zalo } = settings;
  const body = html`<div class="bai chu-web">
<header>${crumbs(t`Giới thiệu`)}
  ${photo && html`<img class="chu-anh" src="/anh/${photo}" alt="${name}" width="160" height="160">`}
  <h1>Mình là ${name}</h1>
  ${intro.split('\n').filter((line) => line.trim()).map((line) => html`<p>${line}</p>`)}
  ${zalo && html`<p>${withApp(settings, t`Số điện thoại và Zalo của mình:`)} <a href="tel:${shownPhone(settings).replaceAll(' ', '')}">${shownPhone(settings)}</a></p>
  <p class="hai-nut">${zaloButton(settings, t`Nhắn Zalo cho ${name}`, t`Chào ${name}, mình muốn hỏi phòng ở Ninh Bình.`)}<a class="nut nut-vien" href="/">Xem chỗ ở trên bản đồ</a></p>`}
</header>
<section>
  <h2>Mình giúp bạn thế nào</h2>
  <ol class="chu-buoc">
    <li>Bạn chọn một chỗ ở, rồi gửi ngày đi, số khách và số Zalo.</li>
    <li>Mình hỏi phòng trống và giá cho đúng ngày đó.</li>
    <li>Mình nhắn lại qua Zalo để bạn quyết định. Gửi yêu cầu chưa phải là đặt phòng.</li>
  </ol>
  <p class="ghi">Nhiều giá trên web là giá tham khảo. Giá đúng là giá hỏi được cho ngày bạn đi.</p>
</section>
<section>
  <h2>Trước khi chuyển tiền cọc</h2>
  <ul class="chu-buoc">
    <li>Web không thu tiền và không có chỗ nhập thẻ. Trang nào mang tên web mà đòi thanh toán thì bạn đừng làm theo.</li>
    ${zalo && html`<li>Kiểm tra đúng số ${shownPhone(settings)}. Số khác tự nhận là ${name} thì bạn gọi lại số này để hỏi.</li>`}
    <li>Hỏi rõ tiền cọc chuyển cho ai, tên chủ tài khoản là gì và khi huỷ có được trả lại không.</li>
    <li>Xin tên và địa chỉ chỗ ở, ảnh hoặc gọi video xem phòng. Còn thấy chưa chắc thì đừng chuyển.</li>
  </ul>
</section>
</div>`;
  return layout({
    ...page, settings, body, sights, path: ABOUT_PATH, image: photo || undefined,
    title: t`${name} là ai? Giới thiệu ${settings.siteName}`,
    description: t`Người đứng sau ${settings.siteName}, cách hỏi phòng ở Ninh Bình và những điều nên kiểm tra trước khi chuyển tiền cọc.`,
    data: jsonLd(page.publicUrl, breadcrumb(page.publicUrl, [t`Giới thiệu`, ABOUT_PATH])),
  });
}

// Danh sách mọi chỗ ở theo khu. Bấm một chỗ thì mở đúng chỗ đó trên bản đồ. Ô tìm nằm trong site.js.
export function staysPage({ sights, rooms, stays, groups = [], settings, ...page }) {
  const total = stays.length + rooms.length;
  const heading = t`${total} homestay, khách sạn ở Ninh Bình`;
  const areas = Object.entries(Object.groupBy(stays, ({ khu }) => khu)).sort(([, a], [, b]) => b.length - a.length);
  const priced = stays.filter(({ gia }) => gia).length;
  const sources = [...new Set(stays.map(({ nguonGia }) => nguonGia).filter(Boolean))];
  const row = (stay) => {
    const name = html`${stay.bia && html`<img src="/anh/${stay.bia}" alt="" width="72" height="54" loading="lazy">`}<span>${stay.ten}<small>${stay.loai || t`Chỗ ở`}, mã ${homeName(stay.ma)}</small></span>`;
    return html`<li>${page.maps.free ? html`<a href="${stayPath(stay)}">${name}</a>` : name}<b>${stayPrice(stay)}</b></li>`;
  };
  const body = html`
<section class="tranh-dau">
  <img src="/tranh/home-3.svg" alt="" width="640" height="400" fetchpriority="high">
  <div>${crumbs(t`Chỗ ở`)}
  <h1>${heading}</h1>
  <p class="hoi-chu">Tìm theo tên hoặc mở từng khu. Bấm một chỗ để xem ảnh, vị trí và đường tới các điểm chơi.</p></div>
</section>
${rooms.length > 0 && html`<section class="gan-day"><h2>Phòng đang nhận hỏi</h2></section>
<ul class="ds-phong">${rooms.map((room) => roomCard(room))}</ul>`}
${groups.length > 0 && html`<section class="gan-day"><h2>Chọn theo nhu cầu</h2>${groupLinks(groups)}</section>`}
<section class="cho-ds" data-cho-ds>
  <h2>Chọn theo khu</h2>
  <label class="cho-tim" hidden>Tìm tên homestay, khách sạn<input type="search" autocomplete="off" enterkeyhint="search" data-cho-tim></label>
  <p class="ghi" role="status" data-cho-dem></p>
  ${areas.map(([area, list]) => html`<details><summary>${area}<span>${list.length} chỗ</span></summary>
  <ul class="bang-km">${list.sort((a, b) => a.ten.localeCompare(b.ten, 'vi')).map(row)}</ul></details>`)}
  <p class="ghi">${priced < stays.length && t`Chỗ ghi "Hỏi giá" thì web chưa có giá, bạn nhắn Zalo để hỏi. `}${sources.length > 0 && t`Giá có chữ "khoảng" là giá tham khảo một đêm, xem trên ${sources.join('; ')}, có thể khác theo ngày và loại phòng. `}Tên và khu vực theo dữ liệu mở của <a href="https://docs.overturemaps.org/attribution/" target="_blank" rel="noopener">Overture Maps</a>, có thể có chỗ đã đổi tên hoặc nghỉ.</p>
</section>`;
  return layout({
    ...page, settings, body, sights, path: STAYS_PATH,
    title: t`${heading}, xếp theo khu`,
    description: t`Danh sách homestay, khách sạn, resort, bungalow ở Tam Cốc, Tràng An, Hang Múa, trung tâm Ninh Bình và các khu lân cận. Hỏi phòng trống qua Zalo.`,
    data: jsonLd(page.publicUrl, breadcrumb(page.publicUrl, [t`Chỗ ở`, STAYS_PATH]), roomList(page.publicUrl, t`Phòng ở Ninh Bình`, real(rooms))),
  });
}
