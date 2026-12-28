// Ảnh thật của các điểm chơi, lấy từ kho ảnh có giấy phép cho dùng trên web kinh doanh.
// Mỗi ảnh có hai cỡ: public/anh-diem/<mã>.webp (1200 × 750) và <mã>-nho.webp (480 × 300).
// Thêm ảnh thì phải ghi đủ tác giả, giấy phép và trang gốc: trang /nguon-anh hiện đúng các dòng này.
import { html } from './html.js';
import { tr } from './tieng.js';

// `alt`: tả đúng cái có trong ảnh. `author`, `license`, `licenseUrl`, `source`: chép từ trang gốc của ảnh.
export const SIGHT_PHOTOS = {
  'hang-mua': {
    alt: 'Bậc đá lên đỉnh Hang Múa lên đèn lúc chiều tối',
    author: 'Superbass',
    license: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
    source: 'https://commons.wikimedia.org/wiki/File:2024-03-30-Mua_Cave_Dragon_Mountain-3758.jpg',
  },
  'trang-an': {
    alt: 'Thuyền chở khách ở bến Tràng An, hai bên là núi đá vôi',
    author: 'VN.NguyenDucDuy',
    license: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
    source: 'https://commons.wikimedia.org/wiki/File:Trang_An_Landscape_Complex_in_Ninh_Binh.jpg',
  },
  'bich-dong': {
    alt: 'Chùa Bích Động dưới vách núi, phía trước có khóm cây lá đỏ',
    author: 'Jakub Hałun',
    license: 'CC BY 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
    source: 'https://commons.wikimedia.org/wiki/File:Bich_Dong_Pagoda,_Ninh_Binh,_Vietnam,_20240203_1126_5619.jpg',
  },
  'hoa-lu': {
    alt: 'Cổng đền ở Cố đô Hoa Lư với cờ hội hai bên',
    author: 'Rod Waddington',
    license: 'CC BY-SA 2.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/2.0/',
    source: 'https://commons.wikimedia.org/wiki/File:Main_Gate,_Hoa_Lu_(49331567697).jpg',
  },
  'bai-dinh': {
    alt: 'Chùa Bái Đính lên đèn buổi tối, soi bóng xuống mặt hồ',
    author: 'Cosinus01',
    license: 'CC0 1.0',
    licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
    source: 'https://commons.wikimedia.org/wiki/File:B%C3%A1i_%C4%90%C3%ADnh_Temple_Pagodas.png',
  },
  'thung-ui': {
    alt: 'Đường vào Thung Ui với nhà mái ngói dưới chân núi, ảnh chụp năm 2018',
    author: 'Kien1980v',
    license: 'Phạm vi công cộng',
    licenseUrl: 'https://commons.wikimedia.org/wiki/Template:PD-self',
    source: 'https://commons.wikimedia.org/wiki/File:Thung_Ui.JPG',
  },
  'pho-co-hoa-lu': {
    alt: 'Thuyền treo đèn lồng ở phố cổ Hoa Lư',
    author: 'Cát trắng',
    license: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
    source: 'https://commons.wikimedia.org/wiki/File:Hoa_Lu_Ancient_Town_1.jpg',
  },
  'van-long': {
    alt: 'Thuyền nan trên đầm Vân Long, phía sau là núi đá vôi',
    author: 'JakobHosp',
    license: 'CC BY 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
    source: 'https://commons.wikimedia.org/wiki/File:Van_Long_Nature_Reserve_Lowland_Wetland_Halong_Bay_Ninh_Binh_Limestone_Karst_Red_River_Delta_(56241).jpg',
  },
  'cuc-phuong': {
    alt: 'Mặt hồ dưới chân núi rừng Cúc Phương',
    author: 'pululante',
    license: 'CC BY 2.0',
    licenseUrl: 'https://creativecommons.org/licenses/by/2.0/',
    source: 'https://commons.wikimedia.org/wiki/File:Parque_Nacional_de_Cuc_Phuong_(5182009321).jpg',
  },
  'phat-diem': {
    alt: 'Mái cong và tường đá của nhà thờ Phát Diệm',
    author: 'Kien1980v',
    license: 'Phạm vi công cộng',
    licenseUrl: 'https://commons.wikimedia.org/wiki/Template:PD-self',
    source: 'https://commons.wikimedia.org/wiki/File:Phatdiemk-9.jpg',
  },
  'tam-chuc': {
    alt: 'Núi đá trên hồ Tam Chúc',
    author: 'Hoangvantoanajc',
    license: 'CC0 1.0',
    licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
    source: 'https://commons.wikimedia.org/wiki/File:C%E1%BA%A3nh_tr%C3%AAn_H%E1%BB%93_Tam_Ch%C3%BAc,_Ninh_B%C3%ACnh.jpg',
  },
  'den-tran': {
    alt: 'Cổng chính khu đền Trần Nam Định',
    author: 'Handyhuy',
    license: 'CC BY-SA 3.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/3.0/',
    source: 'https://commons.wikimedia.org/wiki/File:DenTran-NamDinh.JPG',
  },
  'tam-coc': {
    alt: 'Thuyền chở lúa trên sông ở Tam Cốc',
    author: 'Tuấn Mai',
    license: 'CC BY 2.0',
    licenseUrl: 'https://creativecommons.org/licenses/by/2.0/',
    source: 'https://commons.wikimedia.org/wiki/File:Tam_Coc_by_Tuan_Mai_%22002%22_(8889012696).jpg',
  },
  'tuyet-tinh-coc': {
    alt: 'Hồ nước giữa thung lũng Am Tiên nhìn từ trên cao',
    author: 'Hòa Nguyễn',
    license: 'CC BY 2.0',
    licenseUrl: 'https://creativecommons.org/licenses/by/2.0/',
    source: 'https://commons.wikimedia.org/wiki/File:Am_Tien_Valley_(38129062024).jpg',
  },
  'thung-nham': {
    alt: 'Đàn cò đậu trên ngọn cây ở vườn chim Thung Nham',
    author: 'Thao 12031993',
    license: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
    source: 'https://commons.wikimedia.org/wiki/File:V%C6%B0%E1%BB%9Dn_chim_Thung_Nham_.jpg',
  },
  'quang-truong': {
    alt: 'Tượng đài vua Đinh Tiên Hoàng ở quảng trường',
    author: 'Kien1980v',
    license: 'CC0 1.0',
    licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
    source: 'https://commons.wikimedia.org/wiki/File:Qu%E1%BA%A3ng_tr%C6%B0%E1%BB%9Dng_%C4%90inh_Ti%C3%AAn_Ho%C3%A0ng_%C4%90%E1%BA%BF_1.jpg',
  },
};

// Ảnh chủ web tải lên trong /quan-tri được ưu tiên, rồi tới ảnh ở đây, cuối cùng là tranh tự vẽ.
export function sightImage(sight) {
  if (sight.photo) return { src: `/anh/${sight.photo}`, alt: sight.name, real: true };
  const credit = SIGHT_PHOTOS[sight.id];
  if (!credit) return { src: `/tranh/${sight.id}.svg`, alt: '' };
  return { src: `/anh-diem/${sight.id}.webp`, small: `/anh-diem/${sight.id}-nho.webp`, alt: tr(credit.alt), real: true, credit };
}

// `describe`: đọc lời tả ảnh. Ảnh nhỏ nằm cạnh tên điểm thì không cần, để máy đọc màn hình khỏi đọc hai lần.
export function sightImg(sight, { eager = false, describe = false, sizes = '240px', className } = {}) {
  const { src, small, alt } = sightImage(sight);
  return html`<img${className && html` class="${className}"`} src="${small ?? src}"${small && html` srcset="${small} 480w, ${src} 1200w" sizes="${sizes}"`} alt="${describe && alt}" width="640" height="400" ${eager ? html`fetchpriority="high"` : html`loading="lazy"`} decoding="async">`;
}

// Dưới ảnh chỉ ghi tên tác giả cho gọn. "Ảnh:" nằm trong span riêng để bản tiếng Anh dịch được. Giấy phép, ảnh gốc và câu báo ảnh đã sửa nằm ở đúng mục của ảnh trong /nguon-anh.
export const creditLine = (sight) => {
  const { credit } = sightImage(sight);
  return credit && html`<p class="ghi nguon-anh"><a href="/nguon-anh#${sight.id}" target="_blank"><span>Ảnh:</span> ${credit.author}</a></p>`;
};
