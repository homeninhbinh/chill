// Dữ liệu cho máy tìm kiếm và công cụ AI: JSON-LD, sitemap.xml, robots.txt, llms.txt.
// Chỉ nhận phòng đã qua toPublic() trong store.js. Toạ độ và địa chỉ không bao giờ xuất hiện ở đây.
import { createHash } from 'node:crypto';
import { sightImage } from './anh-diem.js';
import { headlineSight } from './geo.js';
import { html, jsonForHtml } from './html.js';
import { lang, locale, t, tr } from './tieng.js';

// Trang tiếng Anh có `publicUrl` kết thúc bằng /en. Ảnh và các tệp khác thì chỉ có một địa chỉ.
export const fileRoot = (publicUrl) => publicUrl.replace(/\/en$/, '');

export const km = (value) => (value < 10
  ? value.toFixed(1).replace('.', lang() === 'en' ? '.' : ',')
  : String(Math.round(value)));
export const distance = (value) => t`khoảng ${km(value)} km`;
export const money = (value) => t`${value.toLocaleString(locale())}đ`;
export const priceRange = ({ price, priceMax }) => (priceMax ? t`từ ${money(price)} đến ${money(priceMax)}` : money(price));

// Giá của một chỗ trong danh sách. Giá thấp nhất ghi "từ", giá xem ở nơi khác ghi "khoảng".
export const stayPrice = (stay) => (stay.gia
  ? `${!stay.giaDen && (stay.placeId ? t`từ ` : stay.nguonGia && t`khoảng `) || ''}${priceRange({ price: stay.gia, priceMax: stay.giaDen })}` : t`Hỏi giá`);

const phone = (settings) => settings.zalo && `+84${settings.zalo.slice(1)}`;
const ninhBinh = () => ({ '@type': 'AdministrativeArea', name: t`Ninh Bình, Việt Nam` });
export const real = (rooms) => rooms.filter((room) => !room.sample);

// Không có PUBLIC_URL thì không có địa chỉ đầy đủ, nên bỏ qua dữ liệu có cấu trúc.
export const jsonLd = (publicUrl, ...items) => publicUrl && html`<script type="application/ld+json">${jsonForHtml({
  '@context': 'https://schema.org', '@graph': items.filter(Boolean),
})}</script>`;

export function siteData({ settings, publicUrl }) {
  const id = `${publicUrl}/#web`;
  return [
    {
      '@type': 'Organization', '@id': id, name: settings.siteName, url: `${publicUrl}/`,
      logo: `${fileRoot(publicUrl)}/logo-512.png`, areaServed: ninhBinh(),
      description: t`Giới thiệu phòng và homestay ở Ninh Bình theo khoảng cách tới điểm du lịch. Hỏi và đặt phòng qua Zalo.`,
      ...(settings.zalo && {
        telephone: phone(settings),
        contactPoint: {
          '@type': 'ContactPoint', contactType: t`Đặt phòng`, telephone: phone(settings),
          url: `https://zalo.me/${settings.zalo}`, availableLanguage: 'vi',
        },
      }),
    },
    { '@type': 'WebSite', name: settings.siteName, url: `${publicUrl}/`, inLanguage: lang(), publisher: { '@id': id } },
  ];
}

export const breadcrumb = (publicUrl, ...steps) => ({
  '@type': 'BreadcrumbList',
  itemListElement: [[t`Trang chủ`, '/'], ...steps].map(([name, path], i) => ({
    '@type': 'ListItem', position: i + 1, name, item: `${publicUrl}${path}`,
  })),
});

export const roomList = (publicUrl, name, rooms) => rooms.length > 0 && {
  '@type': 'ItemList', name, numberOfItems: rooms.length,
  itemListElement: rooms.map((room, i) => ({ '@type': 'ListItem', position: i + 1, name: room.name, url: `${publicUrl}${room.url}` })),
};

export const sightData = (publicUrl, sight, text) => ({
  '@type': 'TouristAttraction', name: sight.name, description: text,
  geo: { '@type': 'GeoCoordinates', latitude: sight.lat, longitude: sight.lng },
  address: { '@type': 'PostalAddress', addressRegion: t`Ninh Bình`, addressCountry: 'VN' },
  ...(sightImage(sight).real && { image: `${fileRoot(publicUrl)}${sightImage(sight).src}` }),
});

export function roomData({ room, settings, publicUrl }) {
  const url = `${publicUrl}${room.url}`;
  const accommodation = {
    '@type': 'Accommodation', '@id': `${url}#phong`, name: room.name, url,
    description: roomDescription(room),
    address: { '@type': 'PostalAddress', addressRegion: t`Ninh Bình`, addressCountry: 'VN' },
    ...(room.photos.length && { image: room.photos.map((photo) => `${fileRoot(publicUrl)}/anh/${photo.file}`) }),
    ...(room.guests && { occupancy: { '@type': 'QuantitativeValue', maxValue: room.guests } }),
    ...(room.amenities.length && {
      amenityFeature: room.amenities.map((name) => ({ '@type': 'LocationFeatureSpecification', name: tr(name), value: true })),
    }),
  };
  if (!room.price || room.priceSource) return accommodation;
  const offeredBy = { '@id': `${publicUrl}/#web`, '@type': 'Organization', name: settings.siteName };
  if (room.priceMax) {
    return {
      '@type': 'AggregateOffer', url, itemOffered: accommodation, lowPrice: room.price, highPrice: room.priceMax, priceCurrency: 'VND', offeredBy,
    };
  }
  return {
    '@type': 'Offer', url, itemOffered: accommodation, price: room.price, priceCurrency: 'VND',
    priceSpecification: { '@type': 'UnitPriceSpecification', price: room.price, priceCurrency: 'VND', unitCode: 'DAY', unitText: t`đêm` },
    offeredBy,
  };
}

export function shorten(text, max) {
  const line = text.replace(/\s+/g, ' ').trim();
  if (line.length <= max) return line;
  return `${line.slice(0, max - 1).replace(/\s+\S*$/, '')}…`;
}

// Câu mở đầu nói đủ giá, số khách và khoảng cách, để đọc riêng vẫn hiểu.
export function roomDescription(room) {
  const near = headlineSight(room);
  const facts = [
    t`cách ${near.name} ${distance(near.km)}`,
    room.guests && t`cả Home tối đa ${room.guests} khách`,
    room.price && t`${room.priceSource ? t`giá tham khảo khoảng ` : ''}${priceRange(room)} một phòng một đêm`,
  ].filter(Boolean).join(', ');
  return shorten(t`${room.name} ở Ninh Bình, ${facts}. ${room.types.length > 0 ? t`Loại phòng: ${room.types.join(', ')}. ` : ''}${room.description}`, 160);
}

// Khoá cố định theo địa chỉ web, nên máy chủ và scripts/bao-bing.js tự tính ra cùng một mã.
export const indexNowKey = (publicUrl) => createHash('sha256').update(`indexnow ${publicUrl}`).digest('hex').slice(0, 32);

export const robotsTxt = (publicUrl) => `# Mọi công cụ tìm kiếm và công cụ AI đều được đọc phần dành cho khách.
User-agent: *
Disallow: /quan-tri
Disallow: /api/
${publicUrl && `Sitemap: ${publicUrl}/sitemap.xml\n`}`;

export function sitemap({ publicUrl, paths, rooms, updated }) {
  const day = updated.split('/').reverse().join('-');
  const versions = (path) => [['vi', ''], ['en', '/en']].map(([code, start]) => html`<xhtml:link rel="alternate" hreflang="${code}" href="${publicUrl}${start}${path}"/>`);
  const entry = (path, photos = [], changed) => ['', '/en'].map((start) => html`<url><loc>${publicUrl}${start}${path}</loc>${versions(path)}${changed && html`<lastmod>${changed}</lastmod>`}${photos.map((photo) =>
    html`<image:image><image:loc>${publicUrl}/anh/${photo.file}</image:loc></image:image>`)}</url>\n`);
  return html`<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
${paths.map((path) => entry(path, [], day))}${real(rooms).map((room) => entry(room.url, room.photos))}</urlset>
`.toString();
}

const oneLine = (text) => String(text).replace(/\s+/g, ' ').replace(/[[\]]/g, '').trim();

export function llmsTxt({ settings, publicUrl, rooms, pages, stays, prices, updated }) {
  const link = ([name, path, note]) => `- [${oneLine(name)}](${publicUrl}${path}): ${oneLine(note)}`;
  return [
    `# ${oneLine(settings.siteName)}`,
    '',
    `> Web giới thiệu phòng và homestay ở Ninh Bình, xếp theo khoảng cách tới điểm du lịch.${settings.zalo && ` Hỏi phòng trống và đặt phòng qua Zalo ${settings.zalo}.`}`,
    '',
    `Web không thu tiền trực tuyến. Khoảng cách theo đường đi xe máy là ước tính. Cập nhật ngày ${updated}.`,
    '',
    `Trang tiếng Anh (English version): ${publicUrl}/en/`,
    '',
    '## Cẩm nang',
    ...pages.map(link),
    '',
    '## Giá vé và giờ mở cửa',
    ...prices.map((line) => `- ${oneLine(line)}`),
    '',
    ...(real(rooms).length ? ['## Phòng', ...real(rooms).map((room) => link([room.name, room.url, roomDescription(room)])), ''] : []),
    ...(stays.length ? ['## Chỗ ở và giá tham khảo một phòng một đêm', 'Giá xem trên Google Maps hoặc trang đặt phòng, có thể khác theo ngày và loại phòng.', ...stays.map((stay) => `- ${oneLine(`${stay.ten}, ${stay.loai || 'chỗ ở'}, khu ${stay.khu}: ${stayPrice(stay)}`)}`), ''] : []),
  ].join('\n');
}
