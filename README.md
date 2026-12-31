# Quản lý tiệm giặt – Giặt Là Cô Ba

Phần mềm ghi nhận và theo dõi phiếu giặt cho tiệm **Giặt Là Cô Ba**.

## Công nghệ

- **Backend:** Node.js (`node:http`, `node:sqlite`)
- **Frontend:** React 19 + Vite 7
- **Database:** SQLite (`shop.db`)

## Yêu cầu môi trường

- **Node.js `>= 22.13.0`** (cần để sử dụng `node:sqlite` tích hợp sẵn).

## Cài đặt và Chạy

```bash
npm install
npm run build
npm start
```

Mở trình duyệt tại: `http://localhost:4310`

> Khi phát triển giao diện, có thể chạy `npm start` (backend cổng `4310`) song song với `npm run dev` (Vite dev server cổng `4311`, tự proxy `/api` sang `4310`).

## Biến môi trường

| Biến | Mặc định | Mô tả |
|---|---|---|
| `PORT` | `4310` | Cổng chạy ứng dụng |
| `DB_PATH` | `./shop.db` | Đường dẫn file cơ sở dữ liệu SQLite |

## Chức năng hiện tại

- **Nhập phiếu giặt:** Tên khách, số điện thoại (10 số, bắt đầu bằng `0`), loại dịch vụ (`Giặt` 15.000 đ/kg, `Giặt sấy` 20.000 đ/kg, `Giặt ủi` 30.000 đ/kg), số kg (`> 0` đến `100`), tùy chọn **Giặt gấp**.
- **Tính giá tự động:**
  - Giảm **10%** cho đơn **từ 5 kg trở lên**.
  - **Giặt gấp:** Cộng thêm **30%** (tính sau khi đã giảm giá nếu đơn từ 5 kg) và hẹn trả **trong ngày** (phiếu thường hẹn trả sau 2 ngày).
- **Quản lý danh sách & trạng thái:**
  - Phiếu **GẤP** có nhãn nổi bật và luôn hiển thị ở đầu danh sách (mới nhất trước), tiếp theo là phiếu thường (mới nhất trước).
  - Vòng đời trạng thái: `Mới nhận` → `Đang giặt` → `Chờ trả` → `Đã trả` (và `Đã huỷ` khi đang ở `Mới nhận`).
  - Tìm kiếm theo tên/SĐT và lọc theo trạng thái.
- **Báo cáo ngày:** Hiển thị số phiếu đã trả và tổng doanh thu trong ngày hôm nay.

## Kiểm thử

```bash
npm test
```

Chạy bộ test tự động (`node --test`) trên database tạm thời, không ảnh hưởng dữ liệu thật trong `shop.db`.

## Database và Lưu ý dữ liệu

- Dữ liệu lưu trong file SQLite `shop.db` (hoặc theo biến `DB_PATH`). Không commit file `.db` lên Git.
- Khi nâng cấp trên database cũ, server tự động bổ sung cột `express` (mặc định `0`) mà không làm thay đổi giá hay thông tin các phiếu cũ.
- Luôn sao lưu `shop.db` trước khi nâng cấp hoặc thao tác dữ liệu quan trọng (xem chi tiết hướng dẫn backup/khôi phục trong [docs/handover.md](docs/handover.md)).

## Tài liệu bàn giao

- Chi tiết kiến trúc, API, migration, nợ kỹ thuật và vận hành: [docs/handover.md](docs/handover.md)
- Nhật ký giao việc cho AI: [docs/delegation-log.md](docs/delegation-log.md)

## Việc còn lại

- [ ] In phiếu
