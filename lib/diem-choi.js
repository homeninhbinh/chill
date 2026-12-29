// Thông tin từng điểm du lịch: giá vé, giờ mở cửa, giới thiệu. Mọi con số đều có nguồn.
import { money } from './seo.js';
import { locale, t } from './tieng.js';

// `adult`: 0 là không mất vé, null là chưa tìm được nguồn ghi giá.
// `sources`: nơi lấy giờ mở cửa và giới thiệu, không có thì dùng HOUR_SOURCES.
// Giá vé chép từ trang của Ban quản lý Quần thể danh thắng Tràng An. Khi sửa giá, sửa cả ngày kiểm tra.
export const PRICE_SOURCE = 'https://trangandanhthang.vn/gia-ve-tham-quan-cac-khu-diem-du-lich/';
// Ngày sửa nội dung gần nhất. Hiện trên trang và trong sitemap, nên chỉ đổi khi nội dung đổi thật.
export const UPDATED = '28/12/2026';
export const PRICE_CHECKED = '25/12/2026';

// Trang của Ban quản lý không ghi giờ mở cửa, nên giờ lấy từ hai trang du lịch và chỉ ghi là "khoảng".
export const HOUR_SOURCES = [
  ['An Nam Discovery', 'https://annamdiscovery.vn/gio-mo-cua-trang-an-tam-coc-hang-mua-bai-dinh/'],
  ['nhahangdenuininhbinh.vn', 'https://nhahangdenuininhbinh.vn/du-lich/gia-ve/'],
];

export const GUIDE = {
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
  'thung-ui': {
    adult: 150000, child: 100000, sources: [['Thung Nham', 'https://thungnham.com/thung-ui-ninh-binh/']],
    open: 'Mở khoảng 7:00 đến 17:00.',
    note: 'Vé có thêm đi thuyền là 250.000đ người lớn, 180.000đ trẻ em.',
    about: 'Thung Ui là khu du lịch mới ở gần chùa Bái Đính, mở cửa từ Tết Bính Ngọ 2026. Khách vào thung lũng bằng xe điện, dạo quanh hồ Ngọc và đàn Kính Thiên giữa núi.',
    stay: 'Thung Ui chỉ cách chùa Bái Đính vài km, nên ghép hai nơi trong một ngày là tiện nhất.',
  },
  'thung-nham': {
    adult: 150000, child: 100000, sources: [['Thung Nham', 'https://thungnham.com/bang-gia-ve-cac-diem-du-lich-ninh-binh/']],
    open: 'Mở từ khoảng 6:30 (mùa hè) hoặc 7:00 (mùa đông), quầy vé đóng khoảng 17:30. Chim về tổ khoảng 16:00 đến 17:30.',
    about: 'Thung Nham là khu sinh thái có vườn chim, hang Bụt và thung lũng giữa núi đá vôi.',
    stay: 'Thung Nham ở phía tây Tam Cốc và Bích Động. Nên tới vào buổi chiều để kịp xem chim về.',
  },
  'thien-ha': {
    adult: 150000, ticket: 'Vé đi bộ vào động', sources: [['Thung Nham', 'https://thungnham.com/dong-thien-ha/']],
    open: 'Mở khoảng 8:00 đến 17:30.',
    note: 'Vé đi thuyền là 200.000đ hoặc 250.000đ, tuỳ tuyến.',
    about: 'Động Thiên Hà có phần hang khô dài khoảng 200 m và hang nước dài khoảng 500 m, với nhiều nhũ đá.',
    stay: 'Đường vào động Thiên Hà ở phía tây dãy núi, nên đi cùng chùa Bái Đính hoặc Thung Ui thì tiện hơn đi từ Tam Cốc.',
  },
  'pho-co-hoa-lu': {
    adult: 0, free: 'Vào phố không mất vé', sources: [['Sun Paradise Land', 'https://sunparadiseland.com/SunParadiseLandHaNam/tin-tuc/pho-co-hoa-lu-co-gi-hap-dan-trong-hanh-trinh-du-lich-ninh-binh-38887']],
    open: 'Nên tới từ khoảng 16:30 và ở lại tới tối, khi phố lên đèn.',
    note: 'Đi thuyền trên hồ là 100.000đ người lớn, 80.000đ trẻ em, theo bảng giá của Ban quản lý Tràng An.',
    about: 'Phố cổ Hoa Lư là khu phố đi bộ bên hồ Kỳ Lân, có nhà kiểu xưa, hàng ăn, quà lưu niệm và đèn lồng buổi tối.',
    stay: 'Phố cổ gần Quảng trường Đinh Tiên Hoàng. Ở trong thành phố thì buổi tối đi chơi hai nơi này rất gần.',
  },
  'quang-truong': {
    adult: 0, free: 'Vào quảng trường không mất vé',
    open: 'Đây là quảng trường ngoài trời. Nên đi lúc sáng sớm hoặc chiều tối cho mát.',
    about: 'Quảng trường Đinh Tiên Hoàng là quảng trường lớn của Ninh Bình, có tượng đài vua Đinh Tiên Hoàng, người lập nước Đại Cồ Việt.',
    stay: 'Quảng trường gần phố cổ Hoa Lư, nên đi dạo ở đây rồi sang phố cổ ăn tối.',
  },
  'go-ninh-binh': {
    adult: 0, free: 'Vào siêu thị không mất vé', sources: [['Thư viện Nhà đất', 'https://thuviennhadat.vn/phap-luat/thong-tin-sieu-thi-go-ninh-binh-720927.html'], ['thongtindiadiem.com', 'https://thongtindiadiem.com/sieu-thi-go-ninh-binh-co-gi-review-tat-tan-tat-a-z/']],
    open: 'Mở khoảng 8:00 đến 22:00.',
    about: 'GO! Ninh Bình trước đây tên là Big C, nằm trên đường Trần Nhân Tông, phường Đông Hoa Lư. Trong toà nhà có siêu thị, khu ăn uống và khu chơi cho trẻ em.',
    stay: 'GO! ở phía đông nam thành phố. Hợp để ghé mua đồ, ăn uống, hoặc chơi trong nhà khi trời mưa.',
  },
  'van-long': {
    adult: 100000, child: 50000, sources: [['Vietnam Airlines', 'https://www.vietnamairlines.com/us/vi/plan-book/travel/travel-guide/van-long-wetland-nature-reserve'], ['nhahangdenuininhbinh.vn', 'https://nhahangdenuininhbinh.vn/du-lich/gia-ve/']],
    open: 'Nên đi trong khoảng 8:00 đến 17:00. Một chuyến thuyền dài khoảng 1 giờ rưỡi.',
    about: 'Vân Long là khu bảo tồn đất ngập nước, nơi sống của voọc mông trắng. Chim nước về nhiều từ khoảng tháng 11 tới tháng 4.',
    stay: 'Vân Long ở phía bắc, trên hướng đi Tam Chúc. Ghép hai điểm này trong một ngày thì đỡ phải chạy lại.',
  },
  'cuc-phuong': {
    adult: 60000, child: 10000, sources: [['Sun Paradise Land', 'https://sunparadiseland.com/SunParadiseLandHaNam/tin-tuc/gia-ve-cuc-phuong-2026-moi-nhat-cap-nhat-chi-tiet-tu-a-z-37113'], ['nhahangdenuininhbinh.vn', 'https://nhahangdenuininhbinh.vn/du-lich/gia-ve/']],
    open: 'Mở khoảng 7:00 đến 17:00. Mùa bướm thường từ cuối tháng 4 đến hết tháng 5.',
    note: 'Sinh viên 20.000đ.',
    about: 'Cúc Phương là vườn quốc gia có rừng già, cây chò ngàn năm, động Người Xưa và trung tâm cứu hộ linh trưởng.',
    stay: 'Cúc Phương ở xa về phía tây, nên dành trọn một ngày và ghép với Cơ sở bảo tồn Gấu trên đường.',
  },
  'bao-ton-gau': {
    adult: 50000, child: 30000, sources: [['MIA.vn', 'https://mia.vn/cam-nang-du-lich/co-so-bao-ton-gau-ninh-binh-diem-den-thu-vi-danh-cho-nguoi-yeu-thien-nhien-va-dong-vat-hoang-da-3440']],
    open: 'Mở khoảng 9:00 đến 17:00.',
    about: 'Cơ sở bảo tồn Gấu Ninh Bình do tổ chức FOUR PAWS lập ra để nuôi gấu được cứu hộ. Khách đi trên lối cao để nhìn gấu trong khu bán hoang dã.',
    stay: 'Nơi này cách cổng vườn Cúc Phương khoảng 8 km, nên thường đi chung trong một ngày.',
  },
  'phat-diem': {
    adult: 0, free: 'Vào nhà thờ không mất vé', sources: [['Sun Paradise Land', 'https://sunparadiseland.com/SunParadiseLandHaNam/tin-tuc/nha-tho-phat-diem-diem-hen-kien-truc-dong-tay-doc-dao-tai-ninh-binh-34921'], ['nhahangdenuininhbinh.vn', 'https://nhahangdenuininhbinh.vn/du-lich/gia-ve/']],
    open: 'Nên đi ban ngày và tránh giờ lễ. Khách cần mặc kín đáo.',
    about: 'Nhà thờ đá Phát Diệm được cụ Sáu Trần Lục cho xây vào cuối thế kỷ 19, bằng đá và gỗ, với mái cong giống đình chùa Việt Nam.',
    stay: 'Phát Diệm ở Kim Sơn, phía nam Ninh Bình, nên dành riêng nửa ngày.',
  },
  'tam-chuc': {
    adult: 250000, ticket: 'Vé thuyền khứ hồi', sources: [['VnExpress', 'https://vnexpress.net/cam-nang-du-lich-tam-chuc-4822957.html']],
    open: 'Hãy hỏi giờ chạy thuyền và xe điện trước khi đi. Thuyền tới cổng Tam Quan mất khoảng 30 phút, xe điện khoảng 20 phút.',
    note: 'Vé thuyền kèm xe điện là 300.000đ. Trẻ em cao từ 1 m đến 1,3 m được giảm một nửa.',
    about: 'Tam Chúc là quần thể chùa lớn bên hồ và núi đá, trước thuộc Hà Nam, nay thuộc tỉnh Ninh Bình. Từ chân núi lên chùa Ngọc có 299 bậc đá.',
    stay: 'Tam Chúc ở xa về phía bắc, nên dành trọn một ngày, hoặc ghé trên đường từ Hà Nội về Ninh Bình.',
  },
  'den-tran': {
    adult: null, sources: [['VnExpress', 'https://vnexpress.net/cam-nang-du-lich-den-tran-5044242.html']],
    open: 'Lễ khai ấn diễn ra đêm 14 tháng Giêng âm lịch, dịp này rất đông.',
    about: 'Đền Trần ở phường Nam Định, trước thuộc tỉnh Nam Định, nay thuộc tỉnh Ninh Bình. Khu đền gồm đền Thiên Trường, đền Cố Trạch và đền Trùng Hoa.',
    stay: 'Đền Trần ở xa về phía đông bắc, nên dành riêng nửa ngày.',
  },
};

// Giờ dùng để xếp lịch, lấy từ `open` ở trên, tính bằng phút. `last`: giờ muộn nhất nên bắt đầu.
// `best`: khoảng giờ nên tới. Ba nơi cuối không có nguồn ghi giờ, nên chỉ xếp vào ban ngày.
const at = (hour, minute = 0) => hour * 60 + minute;
export const BOATS = new Set(['trang-an', 'tam-coc', 'van-long']);
export const TIMES = {
  'trang-an': { open: at(7), last: at(15, 30) },
  'tam-coc': { open: at(7, 30), close: at(17) },
  'hang-mua': { open: at(6), last: at(16, 30), best: [[at(6), at(8, 30)], [at(15), at(16, 30)]] },
  'bich-dong': { open: at(7, 30), close: at(16, 30) },
  'hoa-lu': { open: at(7), close: at(17) },
  'tuyet-tinh-coc': { open: at(7), close: at(17) },
  'bai-dinh': { open: at(6), close: at(20) },
  'thung-ui': { open: at(7), close: at(17) },
  'thung-nham': { open: at(7), close: at(17, 30), best: [[at(13, 30), at(14, 30)]] },
  'thien-ha': { open: at(8), close: at(17, 30) },
  'pho-co-hoa-lu': { open: at(17) },
  'quang-truong': { best: [[at(5), at(8, 30)], [at(16), at(20)]] },
  'go-ninh-binh': { open: at(8), close: at(22) },
  'van-long': { open: at(8), close: at(17) },
  'cuc-phuong': { open: at(7), close: at(17) },
  'bao-ton-gau': { open: at(9), close: at(17) },
  'phat-diem': { open: at(7), close: at(17, 30) },
  'tam-chuc': { open: at(7), close: at(17, 30) },
  'den-tran': { open: at(7), close: at(17, 30) },
};

// 90 phút là "1,5 giờ", dưới một giờ thì ghi số phút.
export const hours = (minutes) => (minutes < 60 ? t`${minutes} phút` : t`${(minutes / 60).toLocaleString(locale())} giờ`);

export const adultPrice = (id) => {
  const { adult } = GUIDE[id];
  if (adult === null) return t`Hỏi tại nơi`;
  return adult ? money(adult) : t`Miễn phí`;
};

export const sightPath = (sight) => `/di-choi/${sight.id}`;

// Tổng vé một người lớn cho các điểm, tính một lần khi hai điểm dùng chung vé.
export const ticketTotal = (sights) => sights
  .filter(({ id }) => !sights.some((other) => other.id === GUIDE[id].sharedWith))
  .reduce((sum, { id }) => sum + (GUIDE[id].adult ?? 0), 0);
