# Web phòng Ninh Bình

Khách chọn chỗ muốn chơi và số ngày. Web xếp lịch, vẽ đường đi trên bản đồ, chỉ ra phòng tiện nhất rồi soạn sẵn tin nhắn Zalo để hỏi phòng.

Web chạy bằng Node.js thuần, không dùng thư viện npm. Dữ liệu nằm trong SQLite, đóng gói bằng Docker.

## Chạy thử trên máy

Cần Node.js 22.13 trở lên.

```bash
cp .env.example .env          # tự điền ADMIN_PASSWORD, để trống PUBLIC_URL, đặt TRUST_PROXY=0
npm run mau                   # thêm 3 phòng mẫu, bỏ qua nếu không cần
node --env-file=.env server.js
```

Mở `http://localhost:3000` để xem web và `http://localhost:3000/quan-tri` để quản trị.

## Đưa lên VPS với tên miền nb.ap.vn

1. Ở trang quản lý tên miền, thêm bản ghi DNS: loại `A`, tên trỏ tới `nb.ap.vn` (nhiều trang ghi là `@`), giá trị là IP công khai của VPS.
2. Trên VPS, kiểm tra cổng 80 và 443 còn trống: `sudo ss -ltnp | grep -E ':(80|443) '`. Không hiện gì là còn trống.
3. Chạy:

```bash
cp .env.example .env
docker compose --profile https up -d --build
scripts/dat-khoa.sh           # hỏi mật khẩu quản trị và khoá Google, không hiện ra màn hình
docker compose exec web node scripts/seed-sample.js   # phòng mẫu, không bắt buộc
```

Caddy tự xin và tự gia hạn chứng chỉ HTTPS khi DNS đã trỏ đúng. Tường lửa cần mở cổng 80 và 443.

Nếu cổng 80 hoặc 443 đang có dịch vụ khác dùng thì đừng tắt dịch vụ đó. Chạy `docker compose up -d --build` không có `--profile https`, rồi cho Nginx hoặc Caddy sẵn có chuyển tên miền tới `127.0.0.1:3000`. Máy chủ trung gian phải gửi tiêu đề `X-Forwarded-For`.

Máy ảo Oracle chặn cổng ở cả trang quản lý Oracle lẫn tường lửa trong máy. Trong Cloud Shell, `scripts/oracle.sh web` mở cổng 80 và 443. `scripts/oracle.sh mo` và `dong` mở rồi gỡ đường SSH tạm khi không vào được máy bằng SSH thường.

Luôn vào `/quan-tri` qua HTTPS, vì mật khẩu được gửi qua mạng.

## Việc cần làm sau khi cài

1. Vào `/quan-tri`, mục **Cài đặt**: kiểm tra tên web và số Zalo (mặc định 0929142004). Để trống số thì web không hiện nút Zalo.
   Nhập **Tên của bạn**, lời giới thiệu và ảnh thì web có trang `/gioi-thieu` và ghi tên ở khung hỏi phòng. Các thông tin này chỉ nằm trong cơ sở dữ liệu, đừng ghi vào kho mã công khai.
2. Mục **Điểm du lịch**: dán toạ độ đúng cho các điểm có nhãn vàng "Toạ độ gần đúng", rồi tải ảnh nếu có.
3. Mục **Phòng**: xoá phòng mẫu và thêm phòng thật.

## Thêm nhanh nhiều chỗ ở

Vào `/quan-tri`, mục **Chỗ ở khác**, mở tệp danh sách `.json`, đánh dấu những chỗ đang hợp tác rồi bấm **Thêm vào nháp**. Khách chưa thấy phòng nháp.

Danh sách lấy từ lớp địa điểm của [Overture Maps](https://overturemaps.org) 2026-12-16.0 (giấy phép CDLA Permissive 2.0, một phần Apache 2.0 và CC0), không lấy từ Google Maps. Vị trí có thể sai, nên hãy hỏi chủ nhà trước khi hiện phòng. Tệp có số điện thoại nên không đưa lên kho công khai này.

## Bản đồ

Mặc định web dùng bản đồ miễn phí, không cần khoá và không cần thẻ. Trang `/chuyen-di` và trang phòng vẽ chuyến đi của khách và có nút **Bay thử chuyến đi**. Trang chủ (cũng là `/ban-do`) là bản đồ kín màn hình có ô tìm kiếm, nút lọc, và bảng thông tin kéo lên từ phía dưới trên điện thoại. Chỉ hiện các chỗ ở được chọn. Nhìn xa thì chỗ được quan tâm nhất có ảnh và tên, chỗ khác là chấm nhỏ hoặc chưa hiện, phóng gần thì hiện dần hết. Thứ tự tính theo lượt xem, bấm Zalo và để lại số trong 30 ngày; web còn ít lượt thì theo thứ tự trong `lib/nha-chon.json`. Bấm một phòng thì hiện ảnh, đường đi, số km và số phút tới từng điểm.

Bản đồ mở ra ở kiểu phẳng, chỉ có đường, sông, núi, tên xã, điểm chơi và chỗ ở. Nút **Vệ tinh 3D** chuyển sang ảnh vệ tinh trên địa hình; dữ liệu của kiểu này chỉ tải khi khách bấm.

### Chuyến đi và đường xe máy

- `lib/duong-di.js` tìm đường xe máy trên lưới đường `lib/luoi-duong.json.gz`, chạy ngay trên máy chủ và không gọi dịch vụ ngoài. Số phút là ước tính theo loại đường. Web chọn đường ngắn khi đường vòng không nhanh hơn được ít nhất 1 phút cho mỗi km đi thêm, và tránh lối mòn. Khi có khoá Google, lưới này tắt.
- `test/duong-da-duyet.json` lưu số km web đã duyệt của các nhà khách thấy lúc đầu. `npm test` báo lỗi khi có tuyến dài ra quá mức. Xem tay các tuyến thay đổi rồi mới chạy lại `node scripts/duyet-duong.js`. Không chép số km của Google Maps vào kho mã, vì điều khoản của Google không cho. `lib/soi-duong.js` soi chỗ ở vừa thêm hoặc vừa cho hiện, rồi nhắc trong trang quản trị nếu đường đi đáng ngờ.
- `lib/chuyen-di.js` chia điểm vào từng ngày sao cho chạy xe ít nhất, rồi xếp phòng theo tổng thời gian chạy xe.
- Lịch tính theo giờ: bắt đầu từ giờ khách đến, về kịp giờ khách về, chừa giờ ăn trưa, nhận phòng và trả phòng, tránh giờ đóng cửa và giờ nắng ở Hang Múa. Giờ của từng điểm nằm trong `TIMES` của `lib/diem-choi.js`.
- Khách đổi được thứ tự điểm. Thứ tự nằm trong đường dẫn (`xep=hang-mua,trang-an.tam-coc`, dấu chấm ngăn các ngày) cùng giờ đến `den` và giờ về `ve`, nên đường dẫn trong tin Zalo mở lại đúng lịch của khách.
- `lib/diem-choi.js` giữ giá vé, giờ mở cửa và nguồn của chúng.
- API chỉ nhận mã phòng và mã điểm. API không nhận toạ độ tuỳ ý.

### Mã Home

Khách thấy tên của các chỗ ở được chọn kèm một mã như **Home 001**, vì có nhiều chỗ trùng tên. Địa chỉ, điện thoại và ghi chú chỉ có trong `/quan-tri`. Khách nhắn tên hoặc mã qua Zalo thì vào mục **Phòng**, gõ vào ô **Tra chỗ ở và nhập giá**. Trang `/cho-o` liệt kê các chỗ đó theo khu và có ô tìm tên.

Cũng ở đó có nút **Tải bảng Home về Excel**: mọi mã kèm tên, vị trí và link Google Maps. Điện thoại và địa chỉ không nằm trong kho mã, nên chủ web mở tệp `danh-sach-cho-o.json` trong trang quản trị một lần, máy chủ giữ lại trong bảng `contacts`.

Mã nằm trong bảng `codes` của cơ sở dữ liệu, không đổi và không cấp lại cho chỗ khác. Mã của các chỗ trong `lib/cho-o.json` được xếp ngẫu nhiên và khác với `ma` trong tệp, vì tệp này công khai trên GitHub. Chỗ nào được đăng thành phòng thì giữ nguyên mã. Mất cơ sở dữ liệu là mất mã, nên hãy sao lưu.

### Khách hỏi và hoa hồng

- Mỗi chỗ ở có trang riêng `/cho-o/<mã>/<tên>`. Khung hỏi phòng ở đó cho khách để lại số Zalo và ngày đi, hoặc tự nhắn Zalo với tin soạn sẵn.
- `/quan-tri`, mục **Khách hỏi**: danh sách khách, nút chép tin gửi khách và tin hỏi chủ nhà, tình trạng, tiền phòng, hoa hồng. Khách nhắn thẳng Zalo thì bấm **Ghi khách nhắn ngoài web** để doanh thu tính đủ.
- **Bật thông báo trên máy này** để điện thoại báo khi có khách. iPhone cần thêm trang vào màn hình chính trước. Thông báo đi qua máy chủ của trình duyệt nhưng không mang nội dung nào của khách (`lib/bao-tin.js`).
- Web đếm lượt xem và lượt bấm Zalo của từng chỗ theo ngày, không lưu IP hay cookie của khách. Mục **Nên gặp chủ nhà nào trước** xếp hạng theo số đó.
- Chủ nhà đồng ý hợp tác thì nhập phần trăm hoa hồng. Chỗ đó đứng trước trong danh sách và trang của họ được đưa lên Google. Trang của chỗ chưa hợp tác có `noindex` và ghi rõ là web chỉ giới thiệu.
- Tên, số điện thoại, tin nhắn và ghi chú của khách tự xoá sau 180 ngày kể từ lần sửa cuối (`KEEP_DAYS` trong `lib/khach-hoi.js`). Bản sao lưu vẫn còn các dữ liệu này, nên hãy xoá bản sao lưu cũ. Khách nhắn xin xoá thì bấm **Xoá khách này**.

### Khoảng giá của các chỗ chưa đăng thành phòng

Bảng `stay_prices` giữ giá của các chỗ trong `lib/cho-o.json`. Nhập từng chỗ ở ô tra, hoặc bấm **Mở tệp giá** và chọn tệp JSON dạng `[{ name, lat, lng, price, priceMax, source }]`, khớp theo tên và toạ độ. Dòng có `source` là giá tham khảo: web làm tròn, ghi chữ "khoảng" và ghi nguồn. Giá tự nhập không bị tệp ghi đè. Trên máy chủ thì nạp bằng `sudo docker compose exec -T web node scripts/nap-gia.js < gia.json`. Không đưa tệp giá lên kho mã.

### Ảnh thật của Home

Nên có 3 đến 5 ảnh cho mỗi Home. Khách vuốt xem 5 ảnh đầu ngay ở thẻ phòng, xem hết ở trang phòng. Ảnh thấy biển hiệu hoặc số nhà thì bấm **Che biển hiệu** dưới ảnh trong `/quan-tri`, kéo một khung lên chỗ cần che rồi lưu. Ảnh cũ bị xoá khỏi máy chủ.

### Giá và loại phòng

Mỗi Home có một khoảng giá (thấp nhất, cao nhất) và danh sách loại phòng, mỗi dòng một loại. Web không giữ giá riêng của từng loại: khách chọn loại phòng, tin Zalo soạn sẵn ghi loại đó và hỏi giá chính xác.

### Dữ liệu bản đồ

Tệp của bản đồ nằm trong `public/maplibre` và `public/ban-do-nen`, nên trình duyệt của khách không gọi sang web khác. Đường và nhà cửa có từ Cúc Phương tới Đền Trần (Nam Định), từ Kim Sơn tới Tam Chúc.

| Phần | Nguồn |
| --- | --- |
| Thư viện vẽ | [MapLibre GL JS](https://maplibre.org) 6.23.1, giấy phép BSD |
| Bản đồ dự phòng | [Leaflet](https://leafletjs.com) 1.9.4, giấy phép BSD, chỉ tải khi máy khách không có WebGL 2 (`public/ban-do-2d.js`) |
| Ảnh vệ tinh | Copernicus Sentinel-2, chụp ngày 27/4/2024, đã chỉnh màu |
| Độ cao | [Terrain Tiles](https://github.com/tilezen/joerd/blob/master/docs/attribution.md) của Tilezen Joerd |
| Chỗ ở khác | Overture Maps 2026-12-16.0, giấy phép CDLA Permissive 2.0, Apache 2.0 và CC0 |
| Đường, sông, ruộng, tên xã, lưới đường xe máy | [Overture Maps](https://overturemaps.org) 2026-12-16.0, gồm dữ liệu © OpenStreetMap, giấy phép ODbL |
| Hình nhà cửa | Overture Maps, gộp từ OpenStreetMap, Microsoft ML Buildings và Google Open Buildings, giấy phép ODbL |

Các chỗ ở khác nằm trong `lib/cho-o.json`. Khách nhận tên, mã, loại, khu, giá, ảnh bìa và vị trí qua `/api/cho-o`. Chỗ nào muốn gỡ thì xoá dòng của họ trong tệp, giữ nguyên `ma` của các dòng khác. Các chỗ này không có trên bản đồ Google.

Trên điện thoại, bản đồ tải ô độ cao thưa hơn, vẽ tối đa ở độ nét 2x và tự giảm độ nét khi máy vẽ chậm. Khách bật tiết kiệm dữ liệu thì phải bấm nút mới tải bản đồ.

Dòng ghi nguồn ở góc bản đồ là bắt buộc, đừng xoá.

Muốn làm mới dữ liệu:

```bash
cd scripts/ban-do-nen
pip install -r requirements.txt
python tai-overture.py /tmp/overture
python ve-o-ban-do.py /tmp/overture ../../public/ban-do-nen
python ve-luoi-duong.py /tmp/overture ../../lib/luoi-duong.json.gz
python cat-anh-dia-hinh.py ../../public/ban-do-nen
```

## Giao diện và tranh minh hoạ

Tranh ở trang chủ, ở từng điểm chơi và ở Home chưa có ảnh là hình tự vẽ bằng mã trong `scripts/ve-tranh.js`, không lấy từ web khác. Tải ảnh thật cho điểm chơi hoặc phòng trong `/quan-tri` thì web tự dùng ảnh thật thay tranh.

Ảnh thật có giấy phép nằm ở `public/anh-diem/`, tác giả và giấy phép ghi trong `lib/anh-diem.js` và hiện ở trang `/nguon-anh`. Giấy phép bắt buộc ghi tên tác giả, nên không xoá các dòng này khi còn dùng ảnh. Ảnh bạn tải lên trong `/quan-tri` luôn được ưu tiên.

Thêm một điểm chơi mới thì thêm một cảnh cùng mã vào `SCENES`, rồi chạy `node scripts/ve-tranh.js`. Màu của web nằm ở đầu `public/style.css`.

Logo là `public/icon.svg`, không có chữ nên đổi tên web không ảnh hưởng. `logo-180.png` dùng khi khách lưu web ra màn hình điện thoại, `logo-512.png` dùng cho Google. Đổi logo thì thay cả ba tệp.

## Tiếng Việt và tiếng Anh

Mỗi trang cho khách có hai địa chỉ: `/cam-nang` là tiếng Việt, `/en/cam-nang` là tiếng Anh. Khách đổi bằng nút **English** hoặc **Tiếng Việt** ở đầu trang, trên bản đồ là nút **EN** hoặc **VI** trong ô tìm. Trang quản trị chỉ có tiếng Việt.

- Viết câu mới bằng tiếng Việt ngay trong mã, trong `` html`...` `` hoặc `` t`...` ``, rồi thêm câu đó và bản tiếng Anh vào `lib/tieng-anh.js` (máy chủ) hoặc `public/tieng-anh.js` (trình duyệt). Sửa câu tiếng Việt thì sửa cả ở đó. Thiếu bản dịch thì khách thấy câu tiếng Việt, và `test/tieng-anh.test.js` báo câu nào thiếu ở phần máy chủ. Phần trình duyệt ghi câu thiếu vào console.
- Tên chỗ ở, loại phòng và mô tả bạn tự nhập thì giữ nguyên như đã nhập.
- **Cài đặt** có ô **Lời giới thiệu bằng tiếng Anh** cho trang `/en/gioi-thieu`, và ô **Số WhatsApp cho khách nước ngoài**. Có số này thì bản tiếng Anh dùng WhatsApp thay cho Zalo. Để trống thì vẫn dùng Zalo.
- Khách hỏi phòng từ trang tiếng Anh thì mục khách hỏi ghi rõ, và tin soạn sẵn để trả lời cũng bằng tiếng Anh.

## SEO và công cụ AI

- `/di-choi/<mã điểm>`, `/lich-trinh` và `/cam-nang` là các trang nội dung trong `lib/trang.js`. Giá vé nằm trong `lib/diem-choi.js`, lấy từ trang của Ban quản lý Quần thể danh thắng Tràng An. Khi sửa giá, sửa cả `PRICE_CHECKED`. Nơi miễn phí hoặc chưa rõ giá có nguồn riêng trong `sources`.
- Thêm một điểm chơi: thêm dòng vào `SIGHTS` trong `lib/geo.js` và mục cùng mã trong `GUIDE` và `TIMES` của `lib/diem-choi.js`. Mỗi chuyến xếp nhiều nhất 8 điểm (`MAX_STOPS`).
- `lib/seo.js` tạo dữ liệu có cấu trúc, `/sitemap.xml`, `/robots.txt` và `/llms.txt`. Các tệp này chỉ có khi đặt `PUBLIC_URL` (trừ `/robots.txt`).
- `/homestay/<nhóm>` trong `lib/nhom-cho-o.js` là trang chỗ ở theo nhu cầu: gần Tràng An, gần Tam Cốc, dưới 500.000đ, resort. Số chỗ, giá và số km tính từ danh sách đang hiện, nhóm dưới 3 chỗ thì không có trang. Đừng thêm nhiều trang gần giống nhau, Google coi đó là rác.
- Sửa nội dung hoặc giá vé thì đổi `UPDATED` trong `lib/diem-choi.js`. Ngày này hiện trên trang và trong sitemap.
- Sau khi đưa bản mới lên, chạy `node scripts/bao-bing.js https://nb.ap.vn` để báo Bing. ChatGPT và Copilot có dùng kết quả của Bing.
- Ảnh hiện khi chia sẻ một điểm chơi là `public/anh-diem/<mã>-chia-se.jpg`, cỡ 1200 x 630.
- Phòng không có toạ độ hay địa chỉ trong dữ liệu có cấu trúc. Phòng mẫu không vào sitemap và có `noindex`.
- Để Google biết web nhanh hơn: vào [Google Search Console](https://search.google.com/search-console), thêm `https://nb.ap.vn`, chọn cách xác minh "Thẻ HTML", dán thẻ vào `/quan-tri`, mục **Cài đặt**, rồi gửi `sitemap.xml`. [Bing Webmaster](https://www.bing.com/webmasters) làm tương tự.

## Google Maps, không bắt buộc

Khi `.env` có `GOOGLE_MAPS_BROWSER_KEY`, web chuyển hẳn sang bản đồ Google và chỉ tải khi khách bấm nút:

- Trang chủ: địa hình 3D với mọi phòng và điểm du lịch, không vẽ chuyến đi.
- Trang phòng: bản đồ thường. Bấm một điểm du lịch thì hiện đường đi xe máy, số km và số phút.

Hết lượt hoặc Google lỗi thì ảnh phòng, khoảng cách và nút Zalo vẫn dùng bình thường.

### Tạo khoá

1. Vào [Google Cloud Console](https://console.cloud.google.com/), tạo dự án, gắn tài khoản thanh toán, rồi bật **Maps JavaScript API** và **Routes API**.
2. Vào **Google Maps Platform → Keys & Credentials**, tạo hai khoá:
   - `GOOGLE_MAPS_BROWSER_KEY`: giới hạn **Websites** là `https://nb.ap.vn`, chỉ cho Maps JavaScript API.
   - `GOOGLE_ROUTES_SERVER_KEY`: giới hạn **IP addresses** là IP của VPS, chỉ cho Routes API.
3. Vào **Map Styles → Create style → JSON**, tải tệp `google/kieu-ban-do.json` lên, bấm **Customize**, **Save**, đặt tên rồi **Save** lần nữa.
4. Vào **Map Management → Create map ID**, chọn **JavaScript** và **Vector**. Ở mục **Map styles**, gắn kiểu vừa tạo. Chép mã vào `GOOGLE_MAP_ID`.
5. Tự điền ba giá trị vào `.env`, rồi chạy lại `docker compose --profile https up -d`.

Muốn thử trên máy mình, tạo một khoá trình duyệt riêng cho `http://localhost:3000`.

### Hạn mức

| Lượt gọi | Miễn phí mỗi tháng | Web tự dừng mỗi ngày ở |
| --- | --- | --- |
| Bản đồ thường | 10.000 | 320 |
| Bản đồ 3D | 5.000 | 160 |
| Đường đi | 1.000 (xe máy) | 32 |

Vào **Google Maps Platform → Quotas** và đặt cùng các mức này, để Google cũng chặn khi khoá bị dùng ngoài web. Cảnh báo ngân sách trong Billing chỉ gửi email, không tự chặn chi phí.

Web chỉ lưu số lượt đã dùng trong ngày. Quãng đường, thời gian và đường đi không được lưu, vì điều khoản của Google không cho phép.

## Sao lưu trước khi cập nhật

```bash
docker compose exec web node scripts/backup.js
docker compose cp web:/data/sao-luu ./sao-luu
docker compose --profile https up -d --build
```

Không chạy `docker compose down -v`, vì `-v` xoá volume chứa toàn bộ dữ liệu.

## Ảnh của các chỗ ở

Ảnh của các chỗ trong `lib/cho-o.json` không nằm trong kho mã. Chuẩn bị một thư mục có `anh.json` dạng `[{ name, lat, lng, photos: [{ file, small }] }]` và các tệp ảnh, đóng thành tệp tar, chép lên máy chủ rồi nạp khi web đang chạy:

```bash
bash scripts/nap-anh.sh /thư-mục-có-các-tệp-tar
```

Mỗi chỗ có tối đa 50 ảnh, ảnh đầu là ảnh bìa. Thẻ trên bản đồ có 6 ảnh đầu và nút mở cả bộ (`public/bo-anh.js`), ảnh chỉ tải khi khách xem tới. Nạp lại một chỗ thì ảnh của chỗ đó được thay; thêm `--them` ở cuối lệnh thì giữ ảnh cũ và xếp ảnh mới vào sau. Tệp nằm trong `anh-cho-o` của thư mục dữ liệu và không nằm trong bản sao lưu, nên hãy giữ tệp tar. Phòng đã đăng mà chưa có ảnh riêng thì dùng ảnh của chỗ ở cùng mã.

## Khách thấy gì

- Khách chỉ thấy các chỗ ở được đánh dấu trong mục **Homestay trên web** của trang quản trị, và phải có ít nhất một ảnh. Lúc đầu là 58 chỗ trong `lib/nha-chon.json`, chọn theo số sao, số đánh giá và số ảnh, xếp từ nổi bật nhất. Danh sách chỉ dùng một lần khi tạo bảng `stay_picks`, sau đó sửa trong trang quản trị; thứ tự thì bản đồ vẫn dùng. Bỏ dấu chỉ ẩn, ảnh và giá vẫn giữ. Phòng tự đăng thì chỉ cần có ảnh.
- Tên, ảnh, khoảng giá và vị trí của các chỗ đang hiện đều công khai. Địa chỉ, điện thoại chủ nhà và ghi chú riêng thì không. Khách liên hệ qua Zalo của web.
- Chỗ có `gan: true` trong `lib/cho-o.json` là chỗ có toạ độ chưa đáng tin: lệch hơn 100 m so với nguồn khác, trùng toạ độ với từ hai chỗ khác, hoặc rơi xuống nước. Chỗ đó hiện một chấm gần đúng (`roughPlace` trong `lib/geo.js`), kèm vòng tròn, nút **Chỉ đường** tìm theo tên thay vì theo điểm. Kiểm tra lại toạ độ rồi thì xoá `gan`.
- `lib/cho-dat.bin.gz` đánh dấu nước, đất và nhà cửa, tạo bằng `scripts/ban-do-nen/ve-cho-dat.py`.
- `toPublic` trong `lib/store.js` là nơi duy nhất tạo dữ liệu phòng cho khách, và chỉ liệt kê trường được phép.
- Ảnh tải lên bị xoá GPS và thông tin máy ảnh. Web không nhận ra được số điện thoại hay biển hiệu trong ảnh, nên bạn cần tự kiểm tra.

Kho GitHub này công khai, nên ai mở kho cũng đọc được tên và toạ độ trong `lib/cho-o.json` (dữ liệu mở của Overture). Không đưa `.env` hoặc thư mục `data` lên kho.

## Cấu trúc

| Tệp | Nội dung |
| --- | --- |
| `server.js` | Đường dẫn, API quản trị, tiêu đề bảo mật CSP |
| `lib/geo.js` | Điểm du lịch, khoảng cách, vị trí gần đúng |
| `lib/store.js` | SQLite, tệp ảnh, dữ liệu cho khách xem |
| `lib/images.js` | Kiểm tra ảnh và xoá thông tin ẩn |
| `lib/views.js`, `lib/html.js` | HTML |
| `lib/tieng.js`, `lib/tieng-anh.js`, `public/cau.js` | Bản tiếng Anh: ngôn ngữ của trang, bảng dịch, cách dịch |
| `lib/seo.js` | Dữ liệu có cấu trúc, sitemap, robots, llms.txt |
| `lib/trang.js` | Trang đi chơi, lịch trình, cẩm nang |
| `lib/google.js` | Hạn mức, CSP trang bản đồ, gọi Routes API |
| `lib/khach-hoi.js`, `lib/bao-tin.js` | Khách hỏi phòng, lượt quan tâm, hoa hồng và thông báo |
| `lib/auth.js` | Đăng nhập, giới hạn số lần thử |
| `Caddyfile` | HTTPS cho tên miền |
| `public/` | Giao diện khách và trang quản trị |
| `public/nen-ban-do.js` | Phần chung của bản đồ miễn phí: màu sắc, kiểu phẳng và vệ tinh 3D |
| `public/dia-hinh.js`, `public/bang-keo.js` | Trang bản đồ kín màn hình và bảng kéo |
| `lib/cho-o.js` | Các chỗ ở khác |
| `lib/noi-sang.json` | Các nơi sang: mã địa điểm Google Maps cho nút Chỉ đường, số phòng kèm nguồn |
| `public/ban-do.js` | Bản đồ Google |
| `public/ghim.js` | Ghim và vòng tròn dùng chung cho hai bản đồ |
| `google/` | Kiểu bản đồ để tải lên Google Cloud |
| `scripts/` | Phòng mẫu, sao lưu, cài đặt và tạo dữ liệu bản đồ |

## Kiểm tra

```bash
node --test
```

Phông chữ Phudu và Be Vietnam Pro dùng giấy phép SIL Open Font License, xem trong `public/fonts`.
