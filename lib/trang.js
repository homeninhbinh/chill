// Trang đi chơi cho từng điểm du lịch, trang lịch trình và trang cẩm nang.
import { distanceKm } from './geo.js';
import { html } from './html.js';
import { breadcrumb, jsonLd, km, money, real, roomList, sightData } from './seo.js';
import { layout, roomCard, zaloButton } from './views.js';

// Giá vé chép từ trang của Ban quản lý Quần thể danh thắng Tràng An. Khi sửa giá, sửa cả ngày kiểm tra.
const PRICE_SOURCE = 'https://trangandanhthang.vn/gia-ve-tham-quan-cac-khu-diem-du-lich/';
const PRICE_CHECKED = '25/12/2026';

// Trang của Ban quản lý không ghi giờ mở cửa, nên giờ lấy từ hai trang du lịch và chỉ ghi là "khoảng".
const HOUR_SOURCES = [
  ['An Nam Discovery', 'https://annamdiscovery.vn/gio-mo-cua-trang-an-tam-coc-hang-mua-bai-dinh/'],
  ['nhahangdenuininhbinh.vn', 'https://nhahangdenuininhbinh.vn/du-lich/gia-ve/'],
];

const GUIDE = {
  'trang-an': {
    adult: 300000, child: 150000,
    open: 'Bán vé từ khoảng 7:00. Nên tới bến trước 15:30 vì một chuyến thuyền kéo dài khoảng 3 giờ.',
    about: 'Tràng An là tuyến đi thuyền xuyên hang giữa núi đá vôi, thuộc Quần thể danh thắng Tràng An được UNESCO ghi danh Di sản thế giới năm 2014.',
    stay: 'Tràng An nằm giữa các điểm chính: Hang Múa và Tam Cốc ở phía nam, Cố đô Hoa Lư và Tuyệt Tình Cốc ở phía bắc. Ở gần đây hợp với khách muốn đi cả hai phía mà không đổi phòng.',
  },
  'tam-coc': {
    adult: 250000, child: 120000, ticket: 'Vé tuyến Tam Cốc – Bích Động',
    open: 'Bến thuyền chạy khoảng 7:30 đến 17:00. Lúa thường chín vàng khoảng cuối tháng 5.',
    about: 'Tam Cốc là tuyến đi thuyền trên sông Ngô Đồng, qua ba hang nước là Hang Cả, Hang Hai và Hang Ba.',
    stay: 'Từ Tam Cốc tới Hang Múa và Bích Động đều gần. Ở khu này hợp với khách muốn đi xe đạp giữa các điểm. Từ 1/7/2025, xã Ninh Hải cũ, nơi có bến Tam Cốc, thuộc phường Nam Hoa Lư.',
  },
  'hang-mua': {
    adult: 150000,
    open: 'Mở từ khoảng 6:00. Muốn ngắm hoàng hôn thì nên tới chân núi trước 16:30.',
    about: 'Hang Múa nổi tiếng với khoảng 500 bậc đá lên đỉnh núi Ngoạ Long, nhìn xuống sông Ngô Đồng và cánh đồng Tam Cốc.',
    stay: 'Ở gần Hang Múa thì tiện lên núi lúc sáng sớm hoặc chiều muộn, khi trời bớt nắng. Tam Cốc và Bích Động cũng ở gần.',
  },
  'bich-dong': {
    adult: 250000, child: 120000, ticket: 'Vé tuyến Tam Cốc – Bích Động', sharedWith: 'tam-coc',
    open: 'Mở khoảng 7:30 đến 16:30.',
    note: 'Nếu chỉ vào chùa Bích Động mà không đi thuyền, hãy hỏi tại cổng vì bảng giá không ghi riêng.',
    about: 'Bích Động là ngôi chùa cổ dựng theo ba tầng núi: chùa Hạ, chùa Trung và chùa Thượng.',
    stay: 'Bích Động ở phía tây Tam Cốc và gần Hang Múa. Ở quanh đây vẫn tiện đi hai điểm đó.',
  },
  'hoa-lu': {
    adult: 20000, child: 10000,
    open: 'Mở khoảng 7:00 đến 17:00.',
    about: 'Cố đô Hoa Lư là kinh đô của nước Đại Cồ Việt từ năm 968 đến 1010. Khách tới thăm đền vua Đinh Tiên Hoàng và đền vua Lê Đại Hành.',
    stay: 'Cố đô Hoa Lư ở sát Tuyệt Tình Cốc, nên đi hai điểm trong một buổi là tiện nhất. Từ 1/7/2025, xã Trường Yên cũ, nơi có khu đền, thuộc phường Tây Hoa Lư.',
  },
  'tuyet-tinh-coc': {
    adult: 100000, child: 30000, ticket: 'Vé động Am Tiên',
    open: 'Mở khoảng 7:00 đến 17:00.',
    about: 'Tuyệt Tình Cốc là tên khách hay gọi khu động Am Tiên, có hồ nước xanh nằm giữa vách núi.',
    stay: 'Tuyệt Tình Cốc ở sát Cố đô Hoa Lư. Khách ở khu này thường ghép hai điểm trong một buổi.',
  },
  'bai-dinh': {
    adult: 150000, child: 100000, ticket: 'Vé xe điện khứ hồi',
    open: 'Mở từ khoảng 6:00. Xe điện thường chạy tới khoảng 20:00.',
    about: 'Chùa Bái Đính là quần thể chùa lớn, có hành lang tượng La Hán.',
    stay: 'Bái Đính nằm về phía tây, xa Tam Cốc và Hang Múa hơn các điểm khác. Nếu còn muốn đi thuyền, ở quanh Tràng An sẽ đỡ phải đi lại.',
  },
};

const MAX_ROOMS = 12;
const duration = (minutes) => (minutes % 60 ? `${String(minutes / 60).replace('.', ',')} giờ` : `${minutes / 60} giờ`);
const others = (sight, sights) => sights.filter(({ id }) => id !== sight.id)
  .map((other) => ({ ...other, km: distanceKm(sight, other) })).sort((a, b) => a.km - b.km);

export const sightPath = (sight) => `/di-choi/${sight.id}`;
export const guidePages = (sights) => [
  ['Lịch trình Ninh Bình 1, 2 và 3 ngày', '/lich-trinh', 'Đi điểm nào trong từng buổi, thời gian mỗi điểm và nên ở đâu cho tiện.'],
  ['Nên ở khu nào khi đi Ninh Bình', '/cam-nang', 'So sánh các khu, giá vé tham quan, khoảng cách giữa các điểm và cách đặt phòng.'],
  ...sights.map((sight) => [`Đi chơi ${sight.name}`, sightPath(sight), GUIDE[sight.id].about]),
];

const crumbs = (name) => html`<nav class="duong-dan" aria-label="Vị trí trang"><a href="/">Trang chủ</a> <span aria-hidden="true">/</span> <span aria-current="page">${name}</span></nav>`;
const source = html`<p class="ghi">Giá tham khảo từ <a href="${PRICE_SOURCE}" target="_blank" rel="noopener">Ban quản lý Quần thể danh thắng Tràng An</a>, kiểm tra ngày ${PRICE_CHECKED}. Giá có thể đổi, hãy xem lại trước khi đi.</p>`;

export function sightPage({ sight, sights, rooms, settings, ...page }) {
  const guide = GUIDE[sight.id];
  const near = others(sight, sights);
  const kmTo = (room) => room.sights.find(({ id }) => id === sight.id).km;
  const list = [...rooms].sort((a, b) => kmTo(a) - kmTo(b)).slice(0, MAX_ROOMS);
  const heading = `Đi chơi ${sight.name}`;
  const path = sightPath(sight);
  const body = html`
<section class="hoi">
  ${crumbs(heading)}
  <h1>${heading}</h1>
  <p class="hoi-chu">${guide.about}</p>
</section>
<div class="bai">
  <section>
    <h2>Giá vé và thời gian</h2>
    <p>${guide.ticket ?? `Vé ${sight.name}`}: <b>${money(guide.adult)}</b> một người lớn${guide.child && html`, <b>${money(guide.child)}</b> một trẻ em`}. Nên dành khoảng ${duration(sight.minutes)}. ${guide.note}</p>
    <p>${guide.open}</p>
    ${source}
    <p class="ghi">Giờ mở cửa là giờ gần đúng, theo ${HOUR_SOURCES.map(([name, url], i) => html`${i > 0 && ' và '}<a href="${url}" target="_blank" rel="noopener">${name}</a>`)}. Ngày lễ và mùa mưa có thể khác.</p>
  </section>
  <section>
    <h2>Đi cùng điểm nào?</h2>
    <p>${guide.stay}</p>
    <ul class="bang-km">${near.map((other) => html`<li><a href="${sightPath(other)}">${other.name}</a><b>${km(other.km)} km</b></li>`)}</ul>
    <p class="ghi">Tính theo đường chim bay, đường đi thật dài hơn. <a href="/lich-trinh">Xem lịch trình 1, 2 và 3 ngày</a>.</p>
  </section>
</div>
<section class="gan-day"><h2>Phòng gần ${sight.name}</h2></section>
${list.length
    ? html`<ul class="ds-phong">${list.map((room, i) => roomCard(room, sight, i === 0))}</ul>`
    : html`<p class="trong trong-gon">Chưa có phòng nào được đăng. ${zaloButton(settings, 'Hỏi phòng qua Zalo')}</p>`}`;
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

export function tripPage({ sights, settings, ...page }) {
  const day = ({ title, stops, why }) => {
    const places = stops.map((id) => sights.find((sight) => sight.id === id));
    const total = places.reduce((sum, sight) => sum + sight.minutes, 0);
    return html`<h3>${title}</h3><p>${why} Riêng thời gian chơi khoảng ${duration(total)}, chưa tính đi lại và ăn trưa.</p>
    <ol class="bang-km">${places.map((sight, i) => html`<li><span><a href="${sightPath(sight)}">${sight.name}</a>, khoảng ${duration(sight.minutes)}${i > 0 && html`<br><small>cách ${places[i - 1].name} ${km(distanceKm(places[i - 1], sight))} km</small>`}</span><b>${stops.includes(GUIDE[sight.id].sharedWith) ? 'Chung vé Tam Cốc' : money(GUIDE[sight.id].adult)}</b></li>`)}</ol>`;
  };
  const heading = 'Lịch trình Ninh Bình 1, 2 và 3 ngày';
  const body = html`
<section class="hoi">
  ${crumbs('Lịch trình')}
  <h1>${heading}</h1>
  <p class="hoi-chu">Có một ngày thì đi Hang Múa, Tràng An và Cố đô Hoa Lư. Có hai ngày thì thêm Tam Cốc, Bích Động và Tuyệt Tình Cốc. Có ba ngày thì thêm chùa Bái Đính.</p>
</section>
<div class="bai">
  <section><h2>Ninh Bình 1 ngày</h2>${day(ONE_DAY)}</section>
  <section><h2>Ninh Bình 2 ngày 1 đêm</h2>${DAYS.slice(0, 2).map(day)}
    <p class="lich-o">Nên ở quanh Tam Cốc hoặc Tràng An, để cả hai ngày đều không phải đi xa.</p></section>
  <section><h2>Ninh Bình 3 ngày 2 đêm</h2><p>Hai ngày đầu như lịch 2 ngày 1 đêm, rồi thêm một ngày.</p>${day(DAYS[2])}
    <p class="lich-o">Nên ở quanh Tràng An, vì khu này nằm giữa các điểm.</p></section>
  <section><h2>Chọn phòng cho chuyến đi</h2>
    <p>Mỗi trang phòng có khoảng cách tới từng điểm và mục xếp lịch một ngày từ chính phòng đó. <a href="/">Xem các phòng</a> hoặc <a href="/cam-nang">so sánh các khu ở</a>.</p>
    <p class="lich-o">${zaloButton(settings, 'Hỏi phòng qua Zalo')}</p>
    <p class="ghi">Số tiền là giá vé một người lớn. Bái Đính là vé xe điện khứ hồi. Khoảng cách tính theo đường chim bay, thời gian chơi là gợi ý.</p>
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
  const link = (id) => html`<a href="/di-choi/${id}">${sights.find((sight) => sight.id === id).name}</a>`;
  const zalo = settings.zalo && html`Zalo <a href="https://zalo.me/${settings.zalo}" target="_blank" rel="noopener">${settings.zalo}</a>`;
  const body = html`
<section class="hoi">
  ${crumbs('Cẩm nang')}
  <h1>${heading}</h1>
  <p class="hoi-chu">Đi lần đầu và muốn thăm nhiều điểm thì nên ở quanh Tràng An, vì khu này nằm giữa. Thích đồng lúa và đi xe đạp thì ở quanh Tam Cốc. Thích di tích và chùa thì ở gần Cố đô Hoa Lư.</p>
</section>
<div class="bai">
  <section>
    <h2>So sánh ba khu ở</h2>
    <h3>Quanh Tam Cốc, Hang Múa, Bích Động</h3>
    <p>Ba điểm ${link('tam-coc')}, ${link('hang-mua')} và ${link('bich-dong')} ở gần nhau nhất. Hợp với khách ở một đêm, muốn ngắm đồng lúa và leo núi.</p>
    <h3>Quanh Tràng An</h3>
    <p>${link('trang-an')} nằm giữa phía Tam Cốc và phía Hoa Lư. Hợp với khách ở hai đêm và muốn đi cả hai phía.</p>
    <h3>Quanh Cố đô Hoa Lư và Tuyệt Tình Cốc</h3>
    <p>${link('hoa-lu')} và ${link('tuyet-tinh-coc')} ở sát nhau, và gần ${link('bai-dinh')} hơn các khu khác. Hợp với khách thích lịch sử và đi chùa.</p>
  </section>
  <section>
    <h2>Giá vé tham quan</h2>
    <div class="cuon" tabindex="0" role="region" aria-label="Bảng giá vé"><table>
      <thead><tr><th scope="col">Điểm</th><th scope="col">Người lớn</th><th scope="col">Trẻ em</th><th scope="col">Nên dành</th></tr></thead>
      <tbody>${sights.map((sight) => {
        const guide = GUIDE[sight.id];
        return html`<tr><th scope="row"><a href="${sightPath(sight)}">${sight.name}</a>${guide.ticket && html`<br><small>${guide.ticket}</small>`}</th><td>${money(guide.adult)}</td><td>${guide.child ? money(guide.child) : 'Hỏi tại quầy'}</td><td>${duration(sight.minutes)}</td></tr>`;
      })}</tbody>
    </table></div>
    ${source}
  </section>
  <section>
    <h2>Khoảng cách giữa các điểm</h2>
    <div class="cuon" tabindex="0" role="region" aria-label="Bảng khoảng cách"><table class="bang-cheo">
      <thead><tr><th scope="col">Đơn vị: km</th>${sights.map((sight) => html`<th scope="col">${sight.name}</th>`)}</tr></thead>
      <tbody>${sights.map((from) => html`<tr><th scope="row">${from.name}</th>${sights.map((to) => html`<td>${from === to ? '–' : km(distanceKm(from, to))}</td>`)}</tr>`)}</tbody>
    </table></div>
    <p class="ghi">Tính theo đường chim bay, đường đi thật dài hơn.</p>
  </section>
  <section>
    <h2>Hỏi và đặt phòng</h2>
    <h3>Đặt phòng thế nào?</h3>
    <p>Bạn chọn phòng trên web rồi nhắn ${zalo || 'cho web'} để hỏi ngày trống, giá và cách giữ phòng. Web không thu tiền trực tuyến và không có chỗ nhập thẻ.</p>
    <h3>Vì sao có phòng không hiện địa chỉ?</h3>
    <p>Một số phòng chỉ hiện khu vực gần đúng. Bạn nhắn Zalo để nhận địa chỉ chính xác. Khoảng cách của các phòng này có chữ "khoảng".</p>
  </section>
</div>`;
  return layout({
    ...page, settings, body, sights, path: '/cam-nang',
    title: 'Nên ở khu nào khi đi Ninh Bình? Giá vé và khoảng cách',
    description: 'So sánh ở quanh Tràng An, Tam Cốc hay Cố đô Hoa Lư, kèm bảng giá vé tham quan, khoảng cách giữa các điểm và cách đặt phòng.',
    data: jsonLd(page.publicUrl, breadcrumb(page.publicUrl, ['Cẩm nang', '/cam-nang'])),
  });
}
