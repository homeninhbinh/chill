// Trang chỗ ở theo nhu cầu: gần một điểm chơi, theo giá, theo loại. Mọi con số tính từ danh sách đang hiện cho khách.
// Chỉ thêm trang khi khách thật sự cần so sánh. Nhiều trang gần giống nhau thì Google coi là rác.
import { distanceKm } from './geo.js';
import { html } from './html.js';
import { breadcrumb, distance, jsonLd, km, money, shorten, stayPrice } from './seo.js';
import { stayPath } from './cho-o.js';
import { sightPath } from './diem-choi.js';
import { dates, t, tr } from './tieng.js';
import { STAYS_PATH, layout, zaloButton } from './views.js';

const NEAR_KM = 5;
const LEAST = 3;
const CHEAP = 500_000;

const GROUPS = [
  { id: 'gan-trang-an', sight: 'trang-an', name: 'Homestay, khách sạn gần Tràng An',
    fit: 'Tràng An nằm giữa phía Tam Cốc và phía Hoa Lư, nên hợp với khách ở hai đêm và muốn đi cả hai phía. Một chuyến thuyền dài khoảng 3 giờ, ở gần thì dễ ra bến sớm.' },
  { id: 'gan-tam-coc', sight: 'tam-coc', name: 'Homestay, khách sạn gần Tam Cốc',
    fit: 'Tam Cốc, Hang Múa và Bích Động ở gần nhau, nên hợp với khách thích đi xe đạp và ngắm đồng lúa. Lúa thường chín vàng khoảng cuối tháng 5.' },
  { id: 'gan-hang-mua', sight: 'hang-mua', name: 'Homestay, khách sạn gần Hang Múa',
    fit: 'Ở gần Hang Múa thì tiện leo núi lúc sáng sớm hoặc trước hoàng hôn, khi trời bớt nắng. Muốn ngắm hoàng hôn thì nên tới chân núi trước 16:30.' },
  { id: 'gan-bai-dinh', sight: 'bai-dinh', name: 'Homestay, khách sạn gần chùa Bái Đính',
    fit: 'Hợp với khách đi chùa từ sáng sớm hoặc ghép thêm Thung Ui. Bái Đính ở phía tây, xa Tam Cốc và Hang Múa hơn, nên khách chủ yếu đi thuyền thì ở quanh Tràng An tiện hơn.' },
  { id: 'gan-pho-co-hoa-lu', sight: 'pho-co-hoa-lu', name: 'Khách sạn gần phố cổ Hoa Lư, trung tâm Ninh Bình',
    fit: 'Hợp với khách thích buổi tối có chỗ đi dạo, ăn uống và mua đồ. Phố cổ đẹp nhất khi lên đèn, từ khoảng 17:00.' },
  { id: 'duoi-500k', name: 'Homestay, khách sạn Ninh Bình dưới 500.000đ', count: 'homestay, khách sạn có giá tham khảo từ 500.000đ một đêm trở xuống', pick: ({ gia, giaDen }) => gia && (giaDen ?? gia) <= CHEAP,
    fit: 'Các chỗ này có giá tham khảo từ 500.000đ trở xuống cho một phòng một đêm. Cuối tuần và ngày lễ giá thường khác, nên hãy hỏi lại theo đúng ngày bạn đi.' },
  { id: 'resort', name: 'Resort ở Ninh Bình', count: 'resort ở Ninh Bình', pick: ({ loai }) => loai === 'Resort',
    fit: 'Resort hợp với khách muốn dành thời gian nghỉ tại chỗ. Nhiều nơi ở xa các bến thuyền, nên hãy xem số km trước khi chọn.' },
];

export const groupPath = ({ id }) => `/homestay/${id}`;

// Nhóm quá ít chỗ thì không có trang.
export function stayGroups({ stays, sights, ride }) {
  return GROUPS.map((group) => {
    const target = sights.find(({ id }) => id === group.sight);
    // Mỗi chỗ kèm điểm để đo: điểm của trang, hoặc điểm tham quan gần nhất.
    const measured = stays.filter((stay) => (target ? !stay.radius && distanceKm(stay, target) <= NEAR_KM : group.pick(stay))).map((stay) => {
      const to = target ?? sights.filter((sight) => sight.group === 'gan')
        .reduce((best, sight) => (distanceKm(stay, sight) < distanceKm(stay, best) ? sight : best));
      return { ...stay, to, leg: ride(stay, to) };
    }).filter(({ leg }) => !target || leg.km <= NEAR_KM);
    const order = target ? (a, b) => a.leg.km - b.leg.km : (a, b) => (a.gia ?? Infinity) - (b.gia ?? Infinity);
    return { ...group, name: tr(group.name), fit: tr(group.fit), count: tr(group.count), target, stays: measured.sort(order) };
  }).filter((group) => group.stays.length >= LEAST);
}

function facts({ target, stays, count }) {
  const [first, second] = stays;
  const prices = stays.map(({ gia }) => gia).filter(Boolean).sort((a, b) => a - b);
  const top = Math.max(...stays.map(({ gia, giaDen }) => giaDen ?? gia ?? 0));
  return [
    target
      ? t`Web có ${stays.length} chỗ ở cách ${target.name} không quá ${NEAR_KM} km theo đường xe máy. Gần nhất là ${first.ten} (${distance(first.leg.km)}), rồi tới ${second.ten} (${distance(second.leg.km)}).`
      : t`Web có ${stays.length} ${count}.`,
    prices.length > 1 && t`Giá tham khảo một phòng một đêm từ ${money(prices[0])} đến ${money(top)}, một nửa số chỗ có giá từ ${money(prices[Math.floor((prices.length - 1) / 2)])} trở xuống.`,
  ].filter(Boolean).join(' ');
}

export function groupPage({ group, groups, sights, settings, updated, ...page }) {
  const { target, stays, name, fit } = group;
  const path = groupPath(group);
  const answer = facts(group);
  const sources = [...new Set(stays.map(({ nguonGia }) => nguonGia).filter(Boolean))];
  const label = (stay) => html`<img src="/anh/${stay.bia}" alt="" width="72" height="54" loading="lazy"><span>${stay.ten}<small>${stay.loai || t`Chỗ ở`}, cách ${stay.to.name} ${km(stay.leg.km)} km, ${stay.leg.minutes} phút</small><b>${stayPrice(stay)}</b></span>`;
  const body = html`
<section class="bai nhom-dau">
  <nav class="duong-dan" aria-label="Vị trí trang"><a href="/">Trang chủ</a> <span aria-hidden="true">/</span> <a href="${STAYS_PATH}">Chỗ ở</a> <span aria-hidden="true">/</span> <span aria-current="page">${name}</span></nav>
  <h1>${name}</h1>
  <p class="hoi-chu">${answer}</p>
  <p>${fit}</p>
  <p class="hai-nut">${zaloButton(settings, t`Hỏi phòng qua Zalo`, t`Chào bạn, mình muốn tìm phòng: ${name}. Còn phòng trống không ạ?`)}${target && page.maps.free && html`<a class="nut nut-vien" href="/ban-do?gan=${target.id}">Xem trên bản đồ</a>`}</p>
</section>
<section class="cho-ds">
  <h2>${target ? t`Xếp từ gần tới xa` : t`Xếp theo giá`}</h2>
  <ol class="bang-km nhom-ds">${stays.map((stay) => html`<li>${page.maps.free ? html`<a href="${stayPath(stay)}">${label(stay)}</a>` : label(stay)}</li>`)}</ol>
  <p class="ghi">Số km và số phút theo đường xe máy, là ước tính. ${sources.length > 0 && t`Giá tham khảo xem trên ${sources.join('; ')}, có thể khác theo ngày và loại phòng. `}Cập nhật ngày ${dates(updated)}.</p>
  <h2>Xem thêm</h2>
  <ul class="bang-km">${target && html`<li><a href="${sightPath(target)}">${target.name}: giá vé, giờ mở cửa</a></li>`}${groups.filter(({ id }) => id !== group.id).map((other) => html`<li><a href="${groupPath(other)}">${other.name}</a><b>${other.stays.length} chỗ</b></li>`)}<li><a href="/cam-nang">Nên ở khu nào khi đi Ninh Bình</a></li></ul>
</section>`;
  return layout({
    ...page, settings, sights, body, path,
    title: t`${name}: ${stays.length} chỗ, giá và khoảng cách`,
    description: shorten(answer, 160),
    image: target && page.shareImage(target),
    data: jsonLd(page.publicUrl, breadcrumb(page.publicUrl, [t`Chỗ ở`, STAYS_PATH], [name, path]), {
      '@type': 'ItemList', name, numberOfItems: stays.length,
      itemListElement: stays.map((stay, i) => ({ '@type': 'ListItem', position: i + 1, name: stay.ten })),
    }),
  });
}

// Đường dẫn tới các nhóm, đặt ở trang chỗ ở, trang điểm chơi và trang cẩm nang.
export const groupLinks = (groups) => groups.length > 0 && html`<ul class="nhom-lk">${groups.map((group) => html`<li><a href="${groupPath(group)}">${group.name}</a></li>`)}</ul>`;
