# Web phòng Ninh Bình

Khách xem ảnh phòng, biết phòng gần điểm du lịch nào, xếp lịch đi một ngày rồi nhắn Zalo để hỏi phòng.

Web chạy bằng Node.js thuần, không dùng thư viện npm. Dữ liệu nằm trong SQLite, đóng gói bằng Docker.

## Chạy thử trên máy

Cần Node.js 22.13 trở lên.

```bash
cp .env.example .env          # rồi tự điền ADMIN_PASSWORD
npm run mau                   # thêm 3 phòng mẫu, bỏ qua nếu không cần
node --env-file=.env server.js
```

Mở `http://localhost:3000` để xem web và `http://localhost:3000/quan-tri` để quản trị.

## Chạy bằng Docker

```bash
docker compose up -d --build
docker compose exec web node scripts/seed-sample.js   # phòng mẫu, không bắt buộc
```

Web chỉ mở cổng cho chính máy chủ (`127.0.0.1`). Đặt Nginx hoặc Caddy phía trước để có HTTPS, rồi điền `PUBLIC_URL` và `TRUST_PROXY=1`.

Trang quản trị cần HTTPS khi chạy thật, vì mật khẩu được gửi qua mạng.

## Việc cần làm sau khi cài

1. Vào `/quan-tri`, mục **Cài đặt**: kiểm tra tên web và số Zalo (mặc định 0929142004). Để trống số thì web không hiện nút Zalo.
2. Mục **Điểm du lịch**: dán toạ độ đúng cho các điểm có nhãn vàng "Toạ độ gần đúng", rồi tải ảnh nếu có.
3. Mục **Phòng**: xoá phòng mẫu và thêm phòng thật.

## Sao lưu trước khi cập nhật

```bash
docker compose exec web node scripts/backup.js
docker compose cp web:/data/sao-luu ./sao-luu
docker compose up -d --build
```

Không chạy `docker compose down -v`, vì `-v` xoá volume chứa toàn bộ dữ liệu.

## Giấu vị trí

Phòng chọn "Giấu vị trí" (`exact = false`):

- `publicPlace` trong `lib/geo.js` làm tròn vị trí theo ô lưới cố định. Vị trí thật luôn cách điểm làm tròn dưới 400 m.
- Mọi khoảng cách và lịch trình đều tính từ điểm làm tròn.
- `toPublic` trong `lib/store.js` là nơi duy nhất tạo dữ liệu cho khách, và chỉ liệt kê trường được phép. Toạ độ thật, địa chỉ và ghi chú riêng không đi qua đây.
- Ảnh tải lên bị xoá GPS và thông tin máy ảnh. Web không nhận ra được biển hiệu hay số nhà trong ảnh, nên bạn cần tự kiểm tra.

Kho GitHub này công khai. Không đưa `.env` hoặc thư mục `data` lên kho.

## Cấu trúc

| Tệp | Nội dung |
| --- | --- |
| `server.js` | Đường dẫn, API quản trị, tiêu đề bảo mật CSP |
| `lib/geo.js` | Điểm du lịch, khoảng cách, làm tròn vị trí, xếp lịch |
| `lib/store.js` | SQLite, tệp ảnh, dữ liệu cho khách xem |
| `lib/images.js` | Kiểm tra ảnh và xoá thông tin ẩn |
| `lib/views.js`, `lib/html.js` | HTML |
| `lib/auth.js` | Đăng nhập, giới hạn số lần thử |
| `public/` | Giao diện khách và trang quản trị |
| `scripts/` | Phòng mẫu và sao lưu |

## Kiểm tra

```bash
node --test
```

## Chưa có trong bản này

Google Maps, bản đồ địa hình 3D và chỉ đường xe máy thuộc giai đoạn 2.

Phông chữ Phudu và Be Vietnam Pro dùng giấy phép SIL Open Font License, xem trong `public/fonts`.
