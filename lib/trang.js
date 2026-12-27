// Trang đi chơi cho từng điểm du lịch, trang lịch trình và trang cẩm nang.
import { creditLine, SIGHT_PHOTOS, sightImage, sightImg } from './anh-diem.js';
import { GUIDE, HOUR_SOURCES, adultPrice, hours, PRICE_CHECKED, PRICE_SOURCE, sightPath } from './diem-choi.js';
import { homeName, stayPath } from './cho-o.js';
import { staysNear } from './chuyen-di.js';
import { byGroup } from './geo.js';
import { html } from './html.js';
import { MIN_GROUP } from './khach-hoi.js';
import { breadcrumb, jsonLd, km, money, priceRange, real, roomList, sightData } from './seo.js';
import { GROUP_PATH, STAYS_PATH, TRIP_PATH, groupBox, layout, roomCard, stayTiles, zaloButton } from './views.js';

const MAX_STAYS = 8;
const MAX_ROOMS = 12;
const MAX_NEAR = 8;
const others = (sight, sights, ride) => sights.filter(({ id }) => id !== sight.id)
  .map((other) => ({ ...other, km: ride(sight, other).km })).sort((a, b) => a.km - b.km);

export const guidePages = (sights) => [
  ['Lịch trình Ninh Bình 1, 2 và 3 ngày', '/lich-trinh', 'Đi điểm nào trong từng buổi, thời gian mỗi điểm và nên ở đâu cho tiện.'],
  ['Nên ở khu nào khi đi Ninh Bình', '/cam-nang', 'So sánh các khu, giá vé tham quan, khoảng cách giữa các điểm và cách đặt phòng.'],
  ['Homestay, khách sạn ở Ninh Bình', STAYS_PATH, 'Danh sách tên homestay, khách sạn, resort theo từng khu, kèm khoảng giá của chỗ nào đã có.'],
  ['Tìm chỗ ở cho đoàn đi Ninh Bình', GROUP_PATH, `Đoàn từ ${MIN_GROUP} người gửi một yêu cầu gồm ngày, số người, số phòng và ngân sách để được tìm chỗ đủ phòng.`],
  ...sights.map((sight) => [`Đi chơi ${sight.name}`, sightPath(sight), GUIDE[sight.id].about]),
];

const crumbs = (name) => html`<nav class="duong-dan" aria-label="Vị trí trang"><a href="/">Trang chủ</a> <span aria-hidden="true">/</span> <span aria-current="page">${name}</span></nav>`;
const source = html`<p class="ghi">Giá tham khảo từ <a href="${PRICE_SOURCE}" target="_blank" rel="noopener">Ban quản lý Quần thể danh thắng Tràng An</a>, kiểm tra ngày ${PRICE_CHECKED}. Giá có thể đổi, hãy xem lại trước khi đi.</p>`;

function ticketLine(sight) {
  const guide = GUIDE[sight.id];
  if (guide.adult === null) return 'Web chưa tìm được nguồn ghi giá vé, hãy hỏi tại nơi.';
  if (!guide.adult) return `${guide.free}.`;
  return html`${guide.ticket ?? `Vé ${sight.name}`}: <b>${money(guide.adult)}</b> một người lớn${guide.child && html`, <b>${money(guide.child)}</b> một trẻ em`}.`;
}

export function sightPage({ sight, sights, rooms, stays = [], settings, ...page }) {
  const guide = GUIDE[sight.id];
  const sources = guide.sources ?? (guide.adult ? HOUR_SOURCES : []);
  const near = others(sight, sights, page.ride).slice(0, MAX_NEAR);
  const kmTo = (room) => room.sights.find(({ id }) => id === sight.id).km;
  const list = [...rooms].sort((a, b) => kmTo(a) - kmTo(b)).slice(0, MAX_ROOMS);
  const close = staysNear({ stays, sights: [sight], limit: MAX_STAYS });
  const heading = `Đi chơi ${sight.name}`;
  const path = sightPath(sight);
  const body = html`
<section class="tranh-dau">
  ${sightImg(sight, { eager: true, describe: true, sizes: '(min-width: 60rem) 50vw, 100vw' })}
  <div>${crumbs(heading)}
    <h1>${heading}</h1>
    <p class="hoi-chu">${guide.about}</p>
    <dl class="so-lieu"><div><dt>${guide.ticket ?? 'Vé người lớn'}</dt><dd>${adultPrice(sight.id)}</dd></div><div><dt>Nên dành</dt><dd>${hours(sight.minutes)}</dd></div></dl>
    <p class="hai-nut">${page.maps.free && html`<a class="nut" href="/ban-do?gan=${sight.id}">Chỗ ở gần đây</a>`}<a class="nut nut-vien" href="${TRIP_PATH}?diem=${sight.id}&ngay=1#chuyen-di">Thêm vào chuyến đi</a></p>${creditLine(sight)}</div>
</section>
<div class="bai bai-hai">
  <details class="mo-them"><summary><h2>Giá vé và giờ mở cửa</h2></summary>
    <p>${ticketLine(sight)} Nên dành khoảng ${hours(sight.minutes)}. ${guide.note}</p>
    <p>${guide.open}</p>
    ${!sight.confirmed && html`<p class="ghi">Vị trí trên bản đồ là gần đúng. Hãy hỏi đường trước khi đi.</p>`}
    ${guide.adult > 0 && source}
    <p class="ghi">${sources.length > 0 && html`Giờ giấc là gần đúng, theo ${sources.map(([name, url], i) => html`${i > 0 && ' và '}<a href="${url}" target="_blank" rel="noopener">${name}</a>`)}. `}Ngày lễ và mùa mưa có thể khác.</p>
  </details>
  <details class="mo-them"><summary><h2>Đi cùng điểm nào</h2></summary>
    <p>${guide.stay}</p>
    <ul class="bang-km">${near.map((other) => html`<li><a href="${sightPath(other)}">${other.name}</a><b>${km(other.km)} km</b></li>`)}</ul>
    <p class="ghi">Số km theo đường đi xe máy. <a href="/lich-trinh">Xem lịch trình 1, 2 và 3 ngày</a>.</p>
  </details>
</div>
<section class="gan-day"><h2>Phòng gần ${sight.name}</h2></section>
${list.length > 0 && html`<ul class="ds-phong">${list.map((room, i) => roomCard(room, sight, i === 0))}</ul>`}
${close.length > 0 && html`<div class="gan-diem">${stayTiles(close, `?diem=${sight.id}&ngay=1`)}</div>`}
${!list.length && !close.length && html`<p class="trong trong-gon">Chưa có phòng nào được đăng. ${zaloButton(settings, 'Hỏi phòng qua Zalo')}</p>`}`;
  return layout({
    ...page, settings, body, sights, path,
    title: `${sight.name}: giá vé, thời gian đi và phòng gần đó`,
    description: `Đi chơi ${sight.name}, Ninh Bình: giá vé, nên dành bao lâu, đi cùng ${near[0].name} hay ${near[1].name}, và phòng ở gần để tiện đi lại.`,
    image: list[0]?.photos[0]?.file,
    data: jsonLd(page.publicUrl, breadcrumb(page.publicUrl, [heading, path]), sightData(page.publicUrl, sight, guide.about),
      roomList(page.publicUrl, `Phòng gần ${sight.name}`, real(list))),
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
    <ol class="bang-km">${places.map((sight, i) => html`<li><span><a href="${sightPath(sight)}">${sight.name}</a>, khoảng ${hours(sight.minutes)}${i > 0 && html`<br><small>cách ${places[i - 1].name} ${km(page.ride(places[i - 1], sight).km)} km</small>`}</span><b>${stops.includes(GUIDE[sight.id].sharedWith) ? 'Chung vé Tam Cốc' : adultPrice(sight.id)}</b></li>`)}</ol></div>`;
  };
  const onMap = (days) => {
    const query = new URLSearchParams(days.flatMap(({ stops }) => stops.map((id) => ['diem', id])));
    query.set('ngay', days.length);
    return html`<p class="lich-o"><a class="nut" href="/?${query}#chuyen-di">Xem chuyến này trên bản đồ</a></p>`;
  };
  const heading = 'Lịch trình Ninh Bình 1, 2 và 3 ngày';
  const body = html`
<section class="tranh-dau">
  <img src="/tranh/tam-coc.svg" alt="" width="640" height="400" fetchpriority="high">
  <div>${crumbs('Lịch trình')}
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
    <p class="lich-o">${zaloButton(settings, 'Hỏi phòng qua Zalo')}</p>
    <p class="ghi">Số tiền là giá vé một người lớn. Bái Đính là vé xe điện khứ hồi. Số km theo đường đi xe máy, thời gian chơi là gợi ý.</p>
    ${source}</section>
</div>`;
  return layout({
    ...page, settings, body, sights, path: '/lich-trinh',
    title: `${heading}: đi đâu, ở đâu`,
    description: 'Lịch trình đi chơi Ninh Bình 1 ngày, 2 ngày 1 đêm và 3 ngày 2 đêm: điểm từng buổi, thời gian, giá vé và nên ở khu nào cho tiện.',
    data: jsonLd(page.publicUrl, breadcrumb(page.publicUrl, ['Lịch trình', '/lich-trinh'])),
  });
}

export function guidePage({ sights, settings, ...page }) {
  const heading = 'Nên ở khu nào khi đi Ninh Bình?';
  const central = sights.filter(({ group }) => group === 'gan');
  const link = (id) => html`<a href="/di-choi/${id}">${sights.find((sight) => sight.id === id).name}</a>`;
  const zalo = settings.zalo && html`Zalo <a href="https://zalo.me/${settings.zalo}" target="_blank" rel="noopener">${settings.zalo}</a>`;
  const body = html`
<section class="tranh-dau">
  <img src="/tranh/home-1.svg" alt="" width="640" height="400" fetchpriority="high">
  <div>${crumbs('Cẩm nang')}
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
  </section>
  <section>
    <h2>Giá vé tham quan</h2>
    <div class="cuon" tabindex="0" role="region" aria-label="Bảng giá vé"><table>
      <thead><tr><th scope="col">Điểm</th><th scope="col">Người lớn</th><th scope="col">Trẻ em</th><th scope="col">Nên dành</th></tr></thead>
      ${byGroup(sights).map((group) => html`<tbody><tr><th scope="rowgroup" colspan="4" class="nhom">${group.name}</th></tr>${group.sights.map((sight) => {
        const guide = GUIDE[sight.id];
        return html`<tr><th scope="row"><a href="${sightPath(sight)}">${sight.name}</a>${guide.ticket && html`<br><small>${guide.ticket}</small>`}</th><td>${adultPrice(sight.id)}</td><td>${guide.child ? money(guide.child) : guide.adult === 0 ? 'Miễn phí' : 'Hỏi tại quầy'}</td><td>${hours(sight.minutes)}</td></tr>`;
      })}</tbody>`)}
    </table></div>
    ${source}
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
    <p>Bạn chọn phòng trên web rồi nhắn ${zalo || 'cho web'} để hỏi ngày trống, giá và cách giữ phòng. Bạn cũng có thể để lại số Zalo trong trang của phòng, web hỏi rồi nhắn lại. Web không thu tiền trực tuyến và không có chỗ nhập thẻ.</p>
    <h3>Đi đông người thì sao?</h3>
    <p>Đoàn từ ${MIN_GROUP} người thì <a href="${GROUP_PATH}">gửi một yêu cầu cho cả đoàn</a>, khỏi hỏi từng nhà.</p>
    <h3>Vì sao phòng không hiện địa chỉ?</h3>
    <p>Web hiện tên và vị trí của mỗi chỗ ở trên bản đồ. Chỗ nào chưa chắc vị trí thì có vòng tròn quanh chấm. Bạn nhắn Zalo để hỏi phòng, web gửi địa chỉ và đường vào.</p>
  </section>
</div>`;
  return layout({
    ...page, settings, body, sights, path: '/cam-nang',
    title: 'Nên ở khu nào khi đi Ninh Bình? Giá vé và khoảng cách',
    description: 'So sánh ở quanh Tràng An, Tam Cốc hay Cố đô Hoa Lư, kèm bảng giá vé tham quan, khoảng cách giữa các điểm và cách đặt phòng.',
    data: jsonLd(page.publicUrl, breadcrumb(page.publicUrl, ['Cẩm nang', '/cam-nang'])),
  });
}

// Trang cho đoàn. Không hứa mức giảm hay thời gian trả lời, vì giá do từng chủ nhà quyết định.
export function groupPage({ sights, settings, ...page }) {
  const body = html`
<section class="tranh-dau">
  <img src="/tranh/trang-an.svg" alt="" width="640" height="400" fetchpriority="high">
  <div>${crumbs('Đi theo đoàn')}
  <h1>Tìm chỗ ở cho đoàn đi Ninh Bình</h1>
  <p class="hoi-chu">Đoàn từ ${MIN_GROUP} người chỉ cần gửi một yêu cầu. Web hỏi các nhà còn đủ phòng rồi nhắn lại qua Zalo để bạn chọn.</p></div>
</section>
<div class="bai bai-hai bai-doan">
  <section class="hoi-phong" id="hoi-phong"><h2>Đoàn của bạn cần gì?</h2>${groupBox({ settings }) || html`<p>Web chưa nhận yêu cầu lúc này.</p>`}</section>
  <section>
    <h2>Đi giữa tuần dễ hơn cuối tuần</h2>
    <p>Đêm thứ Sáu và thứ Bảy thường kín phòng, khó có một nhà đủ chỗ cho cả đoàn. Đi từ Chủ nhật đến thứ Năm thì dễ ở chung một nơi hơn, và cũng dễ hỏi giá cho đoàn hơn. Riêng lễ Tết ngày nào cũng đông.</p>
    <p>Giá cho đoàn do từng nhà quyết định, nên web hỏi rồi mới báo, không hứa trước mức giảm.</p>
    <h2>Nên hỏi rõ trước khi chốt</h2>
    <ul>
      <li>Cả đoàn ở chung một nơi hay phải chia ra hai nhà.</li>
      <li>Mỗi phòng ngủ mấy người, kê thêm giường hay đệm thì tính bao nhiêu.</li>
      <li>Xe lớn có vào tận nơi và có chỗ đỗ không.</li>
      <li>Cọc bao nhiêu, đổi ngày hoặc bớt phòng thì tính thế nào.</li>
      <li>Giá đã gồm ăn sáng chưa, có nhận nấu bữa chính không.</li>
    </ul>
    <p>Chưa biết đi đâu thì xem <a href="/lich-trinh">lịch trình 1, 2 và 3 ngày</a> hoặc <a href="${STAYS_PATH}">danh sách chỗ ở theo khu</a>.</p>
  </section>
</div>`;
  return layout({
    ...page, settings, body, sights, path: GROUP_PATH,
    title: 'Tìm homestay, khách sạn cho đoàn đi Ninh Bình',
    description: `Đoàn từ ${MIN_GROUP} người đi Ninh Bình: gửi ngày, số người, số phòng và ngân sách một lần, web hỏi các nhà còn đủ phòng rồi nhắn lại qua Zalo.`,
    data: jsonLd(page.publicUrl, breadcrumb(page.publicUrl, ['Đi theo đoàn', GROUP_PATH])),
  });
}

// Giấy phép của ảnh bắt buộc ghi tác giả, nên mọi ảnh trong SIGHT_PHOTOS đều phải có mặt ở đây.
export function creditsPage({ sights, settings, ...page }) {
  const used = sights.filter((sight) => SIGHT_PHOTOS[sight.id]);
  const body = html`<div class="bai">${crumbs('Nguồn ảnh')}<h1>Nguồn ảnh các điểm chơi</h1>
<p>Ảnh dưới đây do các tác giả chia sẻ với giấy phép cho dùng lại. Web đã cắt và thu nhỏ ảnh. Ai muốn dùng lại ảnh thì theo đúng giấy phép ghi bên cạnh. Các tranh vẽ là của web.</p>
<ul class="nguon-ds">${used.map((sight) => {
    const credit = SIGHT_PHOTOS[sight.id];
    return html`<li><img src="${sightImage({ ...sight, photo: null }).small}" alt="" width="96" height="60" loading="lazy"><span><b>${sight.name}</b>${credit.author}, <a href="${credit.licenseUrl}" target="_blank" rel="noopener">${credit.license}</a>. <a href="${credit.source}" target="_blank" rel="noopener">Xem ảnh gốc</a></span></li>`;
  })}</ul></div>`;
  return layout({ ...page, settings, sights, body, path: '/nguon-anh', title: 'Nguồn ảnh các điểm chơi', description: 'Tác giả và giấy phép của ảnh các điểm chơi Ninh Bình trên web.' });
}

// Danh sách mọi chỗ ở theo khu. Bấm một chỗ thì mở đúng chỗ đó trên bản đồ. Ô tìm nằm trong site.js.
export function staysPage({ sights, rooms, stays, settings, ...page }) {
  const total = stays.length + rooms.length;
  const heading = `${total} homestay, khách sạn ở Ninh Bình`;
  const areas = Object.entries(Object.groupBy(stays, ({ khu }) => khu)).sort(([, a], [, b]) => b.length - a.length);
  const priced = stays.filter(({ gia }) => gia).length;
  const sources = [...new Set(stays.map(({ nguonGia }) => nguonGia).filter(Boolean))];
  const row = (stay) => {
    const name = html`${stay.bia && html`<img src="/anh/${stay.bia}" alt="" width="72" height="54" loading="lazy">`}<span>${stay.ten}<small>${stay.loai || 'Chỗ ở'}, mã ${homeName(stay.ma)}</small></span>`;
    return html`<li>${page.maps.free ? html`<a href="${stayPath(stay)}">${name}</a>` : name}<b>${stay.nguonGia && 'khoảng '}${stay.gia ? priceRange({ price: stay.gia, priceMax: stay.giaDen }) : 'Hỏi giá'}</b></li>`;
  };
  const body = html`
<section class="tranh-dau">
  <img src="/tranh/home-3.svg" alt="" width="640" height="400" fetchpriority="high">
  <div>${crumbs('Chỗ ở')}
  <h1>${heading}</h1>
  <p class="hoi-chu">Tìm theo tên hoặc mở từng khu. Bấm một chỗ để xem ảnh, vị trí và đường tới các điểm chơi.</p>
  ${settings.zalo && html`<p>Đi từ ${MIN_GROUP} người? <a href="${GROUP_PATH}">Nhờ tìm chỗ cho cả đoàn</a></p>`}</div>
</section>
${rooms.length > 0 && html`<section class="gan-day"><h2>Phòng đang nhận hỏi</h2></section>
<ul class="ds-phong">${rooms.map((room) => roomCard(room))}</ul>`}
<section class="cho-ds" data-cho-ds>
  <h2>Chọn theo khu</h2>
  <label class="cho-tim" hidden>Tìm tên homestay, khách sạn<input type="search" autocomplete="off" enterkeyhint="search" data-cho-tim></label>
  <p class="ghi" role="status" data-cho-dem></p>
  ${areas.map(([area, list]) => html`<details><summary>${area}<span>${list.length} chỗ</span></summary>
  <ul class="bang-km">${list.sort((a, b) => a.ten.localeCompare(b.ten, 'vi')).map(row)}</ul></details>`)}
  <p class="ghi">${priced < stays.length && 'Chỗ ghi "Hỏi giá" thì web chưa có giá, bạn nhắn Zalo để hỏi. '}${sources.length > 0 && `Giá có chữ "khoảng" là giá tham khảo một đêm, xem trên ${sources.join('; ')}, có thể khác theo ngày và loại phòng. `}Tên và khu vực theo dữ liệu mở của <a href="https://docs.overturemaps.org/attribution/" target="_blank" rel="noopener">Overture Maps</a>, có thể có chỗ đã đổi tên hoặc nghỉ.</p>
</section>`;
  return layout({
    ...page, settings, body, sights, path: STAYS_PATH,
    title: `${heading}, xếp theo khu`,
    description: 'Danh sách homestay, khách sạn, resort, bungalow ở Tam Cốc, Tràng An, Hang Múa, trung tâm Ninh Bình và các khu lân cận. Hỏi phòng trống qua Zalo.',
    data: jsonLd(page.publicUrl, breadcrumb(page.publicUrl, ['Chỗ ở', STAYS_PATH]), roomList(page.publicUrl, 'Phòng ở Ninh Bình', real(rooms))),
  });
}
