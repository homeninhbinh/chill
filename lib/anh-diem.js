// Ảnh thật của các điểm chơi, lấy từ kho ảnh có giấy phép cho dùng trên web kinh doanh.
// Mỗi ảnh có hai cỡ: public/anh-diem/<mã>.webp (1200 × 750) và <mã>-nho.webp (480 × 300).
// Thêm ảnh thì phải ghi đủ tác giả, giấy phép và trang gốc: trang /nguon-anh hiện đúng các dòng này.
import { html } from './html.js';

// `alt`: tả đúng cái có trong ảnh. `author`, `license`, `licenseUrl`, `source`: chép từ trang gốc của ảnh.
export const SIGHT_PHOTOS = {
};

// Ảnh chủ web tải lên trong /quan-tri được ưu tiên, rồi tới ảnh ở đây, cuối cùng là tranh tự vẽ.
export function sightImage(sight) {
  if (sight.photo) return { src: `/anh/${sight.photo}`, alt: sight.name, real: true };
  const credit = SIGHT_PHOTOS[sight.id];
  if (!credit) return { src: `/tranh/${sight.id}.svg`, alt: '' };
  return { src: `/anh-diem/${sight.id}.webp`, small: `/anh-diem/${sight.id}-nho.webp`, alt: credit.alt, real: true, credit };
}

// `describe`: đọc lời tả ảnh. Ảnh nhỏ nằm cạnh tên điểm thì không cần, để máy đọc màn hình khỏi đọc hai lần.
export function sightImg(sight, { eager = false, describe = false, sizes = '240px', className } = {}) {
  const { src, small, alt } = sightImage(sight);
  return html`<img${className && html` class="${className}"`} src="${small ?? src}"${small && html` srcset="${small} 480w, ${src} 1200w" sizes="${sizes}"`} alt="${describe && alt}" width="640" height="400" ${eager ? html`fetchpriority="high"` : html`loading="lazy"`} decoding="async">`;
}

export const creditLine = (sight) => {
  const { credit } = sightImage(sight);
  return credit && html`<p class="ghi nguon-anh">Ảnh: <a href="${credit.source}" target="_blank" rel="noopener">${credit.author}</a>, <a href="${credit.licenseUrl}" target="_blank" rel="noopener">${credit.license}</a>, đã cắt và thu nhỏ.</p>`;
};
