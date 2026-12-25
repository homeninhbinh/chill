// Trang đi chơi cho từng điểm du lịch, trang lịch trình và trang cẩm nang.
import { GUIDE, HOUR_SOURCES, PRICE_CHECKED, PRICE_SOURCE, sightPath } from './diem-choi.js';
import { html } from './html.js';
import { breadcrumb, jsonLd, km, money, real, roomList, sightData } from './seo.js';
import { layout, roomCard, zaloButton } from './views.js';

const MAX_ROOMS = 12;
const duration = (minutes) => (minutes % 60 ? `${String(minutes / 60).replace('.', ',')} giờ` : `${minutes / 60} giờ`);
const others = (sight, sights, ride) => sights.filter(({ id }) => id !== sight.id)
  .map((other) => ({ ...other, km: ride(sight, other).km })).sort((a, b) => a.km - b.km);

export const guidePages = (sights) => [
  ['Lịch trình Ninh Bình 1, 2 và 3 ngày', '/lich-trinh', 'Đi điểm nào trong từng buổi, thời gian mỗi điểm và nên ở đâu cho tiện.'],
  ['Nên ở khu nào khi đi Ninh Bình', '/cam-nang', 'So sánh các khu, giá vé tham quan, khoảng cách giữa các điểm và cách đặt phòng.'],
  ...sights.map((sight) => [`Đi chơi ${sight.name}`, sightPath(sight), GUIDE[sight.id].about]),
];

// Thanh dưới cùng trên điện thoại.
const bar = (settings, address) => settings.zalo && html`<div class="thanh"><a class="nut" href="${address}">Xếp chuyến đi</a>${zaloButton(settings, 'Nhắn Zalo')}</div>`;

const crumbs = (name) => html`<nav class="duong-dan" aria-label="Vị trí trang"><a href="/">Trang chủ</a> <span aria-hidden="true">/</span> <span aria-current="page">${name}</span></nav>`;
const source = html`<p class="ghi">Giá tham khảo từ <a href="${PRICE_SOURCE}" target="_blank" rel="noopener">Ban quản lý Quần thể danh thắng Tràng An</a>, kiểm tra ngày ${PRICE_CHECKED}. Giá có thể đổi, hãy xem lại trước khi đi.</p>`;

export function sightPage({ sight, sights, rooms, settings, ...page }) {
  const guide = GUIDE[sight.id];
  const near = others(sight, sights, page.ride);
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
    <p class="ghi">Số km theo đường đi xe máy. <a href="/lich-trinh">Xem lịch trình 1, 2 và 3 ngày</a>.</p>
  </section>
</div>
<section class="gan-day"><h2>Phòng gần ${sight.name}</h2></section>
${list.length
    ? html`<ul class="ds-phong">${list.map((room, i) => roomCard(room, sight, i === 0))}</ul>`
    : html`<p class="trong trong-gon">Chưa có phòng nào được đăng. ${zaloButton(settings, 'Hỏi phòng qua Zalo')}</p>`}`;
  return layout({
    ...page, settings, body, sights, path, bar: bar(settings, `/?diem=${sight.id}&ngay=1`),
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
    <ol class="bang-km">${places.map((sight, i) => html`<li><span><a href="${sightPath(sight)}">${sight.name}</a>, khoảng ${duration(sight.minutes)}${i > 0 && html`<br><small>cách ${places[i - 1].name} ${km(page.ride(places[i - 1], sight).km)} km</small>`}</span><b>${stops.includes(GUIDE[sight.id].sharedWith) ? 'Chung vé Tam Cốc' : money(GUIDE[sight.id].adult)}</b></li>`)}</ol>`;
  };
  const onMap = (days) => {
    const query = new URLSearchParams(days.flatMap(({ stops }) => stops.map((id) => ['diem', id])));
    query.set('ngay', days.length);
    return html`<p class="lich-o"><a href="/?${query}">Xem chuyến này trên bản đồ</a></p>`;
  };
  const heading = 'Lịch trình Ninh Bình 1, 2 và 3 ngày';
  const body = html`
<section class="hoi">
  ${crumbs('Lịch trình')}
  <h1>${heading}</h1>
  <p class="hoi-chu">Có một ngày thì đi Hang Múa, Tràng An và Cố đô Hoa Lư. Có hai ngày thì thêm Tam Cốc, Bích Động và Tuyệt Tình Cốc. Có ba ngày thì thêm chùa Bái Đính.</p>
</section>
<div class="bai">
  <section><h2>Ninh Bình 1 ngày</h2>${day(ONE_DAY)}${onMap([ONE_DAY])}</section>
  <section><h2>Ninh Bình 2 ngày 1 đêm</h2>${DAYS.slice(0, 2).map(day)}
    <p class="lich-o">Nên ở quanh Tam Cốc hoặc Tràng An, để cả hai ngày đều không phải đi xa.</p>${onMap(DAYS.slice(0, 2))}</section>
  <section><h2>Ninh Bình 3 ngày 2 đêm</h2><p>Hai ngày đầu như lịch 2 ngày 1 đêm, rồi thêm một ngày.</p>${day(DAYS[2])}
    <p class="lich-o">Nên ở quanh Tràng An, vì khu này nằm giữa các điểm.</p>${onMap(DAYS)}</section>
  <section><h2>Chọn phòng cho chuyến đi</h2>
    <p>Mỗi trang phòng có khoảng cách tới từng điểm và mục xếp lịch một ngày từ chính phòng đó. <a href="/">Xem các phòng</a> hoặc <a href="/cam-nang">so sánh các khu ở</a>.</p>
    <p class="lich-o">${zaloButton(settings, 'Hỏi phòng qua Zalo')}</p>
    <p class="ghi">Số tiền là giá vé một người lớn. Bái Đính là vé xe điện khứ hồi. Số km theo đường đi xe máy, thời gian chơi là gợi ý.</p>
    ${source}</section>
</div>`;
  return layout({
    ...page, settings, body, sights, path: '/lich-trinh', bar: bar(settings, '/'),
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
      <tbody>${sights.map((from) => html`<tr><th scope="row">${from.name}</th>${sights.map((to) => html`<td>${from === to ? '–' : km(page.ride(from, to).km)}</td>`)}</tr>`)}</tbody>
    </table></div>
    <p class="ghi">Số km theo đường đi xe máy, từ điểm ở hàng tới điểm ở cột.</p>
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
    ...page, settings, body, sights, path: '/cam-nang', bar: bar(settings, '/'),
    title: 'Nên ở khu nào khi đi Ninh Bình? Giá vé và khoảng cách',
    description: 'So sánh ở quanh Tràng An, Tam Cốc hay Cố đô Hoa Lư, kèm bảng giá vé tham quan, khoảng cách giữa các điểm và cách đặt phòng.',
    data: jsonLd(page.publicUrl, breadcrumb(page.publicUrl, ['Cẩm nang', '/cam-nang'])),
  });
}
