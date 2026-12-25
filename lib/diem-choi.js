// Thông tin từng điểm du lịch: giá vé, giờ mở cửa, giới thiệu. Mọi con số đều có nguồn.

// Giá vé chép từ trang của Ban quản lý Quần thể danh thắng Tràng An. Khi sửa giá, sửa cả ngày kiểm tra.
export const PRICE_SOURCE = 'https://trangandanhthang.vn/gia-ve-tham-quan-cac-khu-diem-du-lich/';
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
};

export const sightPath = (sight) => `/di-choi/${sight.id}`;

// Tổng vé một người lớn cho các điểm, tính một lần khi hai điểm dùng chung vé.
export const ticketTotal = (sights) => sights
  .filter(({ id }) => !sights.some((other) => other.id === GUIDE[id].sharedWith))
  .reduce((sum, { id }) => sum + GUIDE[id].adult, 0);
