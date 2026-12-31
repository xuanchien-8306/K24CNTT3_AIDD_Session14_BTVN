# Tài liệu bàn giao: Giặt Là Cô Ba

- **Hệ thống:** Ứng dụng quản lý phiếu giặt – Tiệm Giặt Là Cô Ba (`laundry-shop`)
- **Ngày bàn giao:** 31/12/2026
- **Trạng thái:** Đã sửa Bug #7, đã triển khai Change Request (Giặt gấp), đã qua review độc lập và xử lý 3 điểm review.

---

## 1. Tổng quan hệ thống

Ứng dụng web nội bộ dùng tại quầy tiệm Giặt Là Cô Ba để:
- Ghi nhận phiếu giặt (tên khách, SĐT, loại dịch vụ, số kg, tùy chọn **Giặt gấp**).
- Tự động tính tiền tạm tính và thành tiền (giảm 10% từ 5 kg, phụ phí +30% cho giặt gấp).
- Theo dõi và chuyển trạng thái xử lý phiếu giặt.
- Tìm kiếm theo tên/SĐT, lọc theo trạng thái, ưu tiên hiển thị phiếu **GẤP** ở đầu danh sách.
- Xem báo cáo số phiếu đã trả và doanh thu theo ngày (mặc định hôm nay).

---

## 2. Công nghệ sử dụng

- **Runtime:** Node.js `>=22.13.0` (kiểm chứng trên `v22.18.0`, dùng module tích hợp `node:http`, `node:sqlite`, `node:fs`, `node:test`).
- **Backend:** Node.js thuần (`server.js`), không dùng framework web ngoài.
- **Database:** SQLite thông qua `DatabaseSync` (`node:sqlite`), lưu tại file `shop.db` (hoặc biến môi trường `DB_PATH`).
- **Frontend:** React `19.1.1`, ReactDOM `19.1.1`, Vite `7.1.5`, `@vitejs/plugin-react` `5.0.2`.

---

## 3. Cách cài đặt và chạy dự án

### Yêu cầu môi trường
- Node.js `>= 22.13.0` (bắt buộc để hỗ trợ `node:sqlite`).

### Cài đặt, Build và Khởi chạy
```bash
npm install
npm run build
npm start
```
Mở trình duyệt tại: `http://localhost:4310`

### Chế độ phát triển (Frontend Dev)
Chạy đồng thời 2 terminal:
- Terminal 1 (Backend API): `npm start` (cổng `4310`)
- Terminal 2 (Frontend Vite có proxy `/api` → `http://localhost:4310`): `npm run dev` (cổng `4311`)

### Biến môi trường
| Biến | Mặc định | Mô tả |
|---|---|---|
| `PORT` | `4310` | Cổng HTTP server backend |
| `DB_PATH` | `./shop.db` | Đường dẫn file SQLite database |

### Kiểm thử tự động
```bash
npm test
```
Chạy toàn bộ test bằng `node --test` (dùng SQLite tạm thời tách biệt, không chạm vào `shop.db` thật).

---

## 4. Kiến trúc và Cấu trúc dự án

### Sơ đồ kiến trúc & Luồng dữ liệu

```mermaid
flowchart LR
    User["Nhân viên quầy (Trình duyệt)"] --> UI["React SPA (src/App.jsx -> dist/)"]
    UI -->|"GET/POST /api/*"| Server["Node.js HTTP Server (server.js :4310)"]
    Server -->|"Static files (dist/)"| UI
    Server -->|"node:sqlite (DatabaseSync)"| DB[("SQLite DB (DB_PATH / shop.db)")]
```

### Sơ đồ vòng đời phiếu giặt

```mermaid
stateDiagram-v2
    [*] --> received : POST /api/orders (Thường: hẹn +2 ngày | Gấp: hẹn trong ngày)
    received --> washing : Chuyển Đang giặt
    received --> cancelled : Huỷ phiếu (có xác nhận)
    washing --> ready : Chuyển Chờ trả
    ready --> delivered : Chuyển Đã trả (ghi delivered_date = hôm nay, cộng doanh thu ngày)
    delivered --> [*]
    cancelled --> [*]
```

### Cấu trúc thư mục chính
- `server.js`: HTTP server, định nghĩa API `/api/*`, khởi tạo & migration SQLite, tính giá backend, phục vụ file tĩnh từ `dist/`.
- `src/main.jsx`: Điểm khởi chạy React mount vào `#root`.
- `src/App.jsx`: Giao diện SPA duy nhất (báo cáo doanh thu ngày, form tạo phiếu + checkbox Giặt gấp, bộ lọc tìm kiếm/trạng thái, danh sách thẻ phiếu có badge `GẤP`).
- `src/preview.js`: Hàm thuần `calculatePreview(service, weight, express)` dùng cho tạm tính trên giao diện và được import trực tiếp vào test.
- `src/style.css`: CSS giao diện (bao gồm `.express-badge`, `.card-express`, `.express-toggle`).
- `index.html`, `vite.config.js`: Cấu hình HTML gốc và Vite (proxy `/api` sang cổng `4310` khi dev).
- `test/discount.test.js`: Regression test cho Bug #7 (giảm 10% từ 5 kg).
- `test/express.test.js`: Test cho chức năng Giặt gấp, thứ tự danh sách, luồng trạng thái, đối chiếu tạm tính FE–BE và tương thích migration DB cũ.
- `docs/evidence/`: Ảnh bằng chứng trước và sau khi sửa Bug #7 (`bug-before-fix.png`, `bug-before-fix-preview.png`, `bug-after-fix.png`, `bug-after-fix-preview.png`).
- `docs/handover.md`, `docs/delegation-log.md`: Tài liệu bàn giao và nhật ký giao việc.

---

## 5. API hiện tại

Toàn bộ endpoint và tên trường dữ liệu cũ đều được giữ nguyên; trường `express` được bổ sung theo hướng tương thích ngược.

### `GET /api/orders`
- **Query params (tùy chọn):**
  - `q`: tìm kiếm gần đúng (không phân biệt hoa thường) theo tên khách hoặc SĐT.
  - `status`: lọc theo trạng thái (`received`, `washing`, `ready`, `delivered`, `cancelled`).
- **Thứ tự trả về:** `ORDER BY express DESC, id DESC` (phiếu **GẤP** đứng đầu, mới nhất trước; tiếp theo là phiếu thường, mới nhất trước).
- **Response `200`:** Mảng các đối tượng phiếu:
  ```json
  {
    "id": 1,
    "customer": "Anh Dũng",
    "phone": "0901000111",
    "service": "wash",
    "weight": 3,
    "total": 45000,
    "status": "delivered",
    "receivedDate": "2026-12-29",
    "pickupDate": "2026-12-31",
    "deliveredDate": "2026-12-31",
    "express": false
  }
  ```

### `POST /api/orders`
- **Request body (JSON):**
  - `customer` (string, bắt buộc, không rỗng sau `trim`).
  - `phone` (string, bắt buộc, đúng 10 chữ số và bắt đầu bằng `0`, regex `/^0\d{9}$/`).
  - `service` (`"wash"` | `"wash_dry"` | `"wash_iron"`).
  - `weight` (number, `> 0` và `<= 100`).
  - `express` (boolean, tùy chọn — bỏ trống mặc định `false`; nếu truyền sai kiểu không phải boolean sẽ trả `400`).
- **Response `201`:** Đối tượng phiếu vừa tạo (kèm `total`, `receivedDate`, `pickupDate`, `express`).
- **Response `400`:** `{ "error": "..." }` khi dữ liệu không hợp lệ.

### `POST /api/orders/:id/status`
- **Request body (JSON):** `{ "status": "washing" | "ready" | "delivered" | "cancelled" }`
- **Chuyển trạng thái hợp lệ:**
  - `received` → `washing` hoặc `cancelled`
  - `washing` → `ready`
  - `ready` → `delivered` (tự động ghi `delivered_date = hôm nay`)
- **Response:** `200` (phiếu sau cập nhật), `404` (không có phiếu), `409` (không chuyển được trạng thái).

### `GET /api/report`
- **Query params (tùy chọn):** `date` (`YYYY-MM-DD`, mặc định hôm nay).
- **Response `200`:** `{ "date": "2026-12-31", "count": 1, "revenue": 45000 }` (tính trên các phiếu có `status = 'delivered'` và `delivered_date = date`).

---

## 6. Nghiệp vụ và Logic tính giá

### Bảng giá theo dịch vụ
| Mã dịch vụ | Tên hiển thị | Đơn giá / kg |
|---|---|---|
| `wash` | Giặt | 15.000 đ |
| `wash_dry` | Giặt sấy | 20.000 đ |
| `wash_iron` | Giặt ủi | 30.000 đ |

### Công thức tính tiền
1. Tính tiền gốc: `t = đơn_giá * số_kg`.
2. **Giảm giá:** Nếu `số_kg >= 5` → giảm 10% (`t = t - t * 0.1` / `t * 0.9`).
3. **Phụ phí Giặt gấp:** Nếu `express === true` → cộng thêm 30% **sau khi** đã giảm giá (`t = t * 1.3`).
4. Làm tròn: `Math.round(t)`.

**Ví dụ đã kiểm chứng:**
- `5 kg` Giặt sấy thường: `20.000 × 5 × 0.9 = 90.000 đ`, hẹn trả `+2 ngày`.
- `3 kg` Giặt sấy gấp: `20.000 × 3 × 1.3 = 78.000 đ`, hẹn trả **trong ngày**.
- `5 kg` Giặt sấy gấp: `20.000 × 5 × 0.9 × 1.3 = 117.000 đ`, hẹn trả **trong ngày**.

### Quy trình xử lý, thanh toán và trả đồ
- **Tạo phiếu:** Mặc định trạng thái `received`. Nếu `express = true`, `received_date` và `pickup_date` dùng chung cùng 1 biến `today` (trong ngày); nếu `express = false`, `pickup_date` là sau 2 ngày.
- **Xử lý & Trả đồ:** Đi tuần tự `received → washing → ready → delivered`. Chỉ được `cancelled` khi đang ở `received` (có hộp thoại xác nhận trên UI).
- **Thanh toán:** Chưa có trạng thái/bước thanh toán độc lập; hệ thống tính doanh thu ngày dựa trên tổng `total` các phiếu đã chuyển sang `delivered` trong ngày đó.

---

## 7. Cấu trúc Database và Migration

- **Vị trí:** File SQLite theo `DB_PATH`, mặc định là `./shop.db` tại thư mục gốc dự án.
- **Bảng `orders`:**
  | Cột | Kiểu | Mô tả |
  |---|---|---|
  | `id` | `INTEGER PRIMARY KEY AUTOINCREMENT` | Mã phiếu |
  | `customer` | `TEXT` | Tên khách hàng |
  | `phone` | `TEXT` | Số điện thoại |
  | `service` | `TEXT` | `wash` / `wash_dry` / `wash_iron` |
  | `weight` | `REAL` | Số kg |
  | `total` | `INTEGER` | Thành tiền (VND) |
  | `status` | `TEXT` | `received` / `washing` / `ready` / `delivered` / `cancelled` |
  | `received_date` | `TEXT` | Ngày nhận (`YYYY-MM-DD`) |
  | `pickup_date` | `TEXT` | Ngày hẹn trả (`YYYY-MM-DD`) |
  | `delivered_date` | `TEXT` | Ngày thực trả (`YYYY-MM-DD` hoặc `NULL`) |
  | `express` | `INTEGER NOT NULL DEFAULT 0` | `0`: thường, `1`: giặt gấp |
- **Seed dữ liệu ban đầu:** Khi bảng `orders` trống (`COUNT(*) == 0`), `server.js` tự chèn 4 phiếu mẫu (Anh Dũng, Chị Mai, Bác Tâm, Chị Hạnh).
- **Migration an toàn (idempotent):** Khi khởi động `server.js`, kiểm tra `PRAGMA table_info(orders)`. Nếu chưa có cột `express`, tự chạy:
  ```sql
  ALTER TABLE orders ADD COLUMN express INTEGER NOT NULL DEFAULT 0
  ```
  Dữ liệu cũ giữ nguyên 100% giá và thông tin, tự động nhận `express = 0`.

---

## 8. Đối chiếu thực tế (Giai đoạn 1) và Các điểm sai trong README cũ

### Ba điều người dùng đã trực tiếp đối chiếu trên trình duyệt
| Điều agent giải thích | Cách người dùng kiểm tra | Kết quả |
|---|---|---|
| Mới mở trang có 4 phiếu mẫu, báo cáo hôm nay hiển thị đã trả 1 phiếu, thu 45.000 đ | Mở `http://localhost:4310` và quan sát danh sách + dòng báo cáo | Đúng |
| Nút thao tác hiển thị đúng theo vòng đời trạng thái (chỉ `Mới nhận` có nút `Huỷ`, `Đã trả` không có nút) | Kiểm tra các nút trên từng thẻ phiếu mẫu | Đúng |
| Nhập 5 kg Giặt sấy tạm tính hiện `90.000 đ`, nhưng phiếu mẫu Chị Hạnh 5 kg đang lưu `100.000 đ` | Nhập thử `5` kg Giặt sấy trên form và đối chiếu thẻ `#4 Chị Hạnh` | Đúng |

### Các điểm sai đã phát hiện trong README cũ (commit `450ca41`)
1. Ghi lệnh chạy `npm run server` (không tồn tại) thay vì `npm run build` + `npm start`.
2. Ghi cổng `http://localhost:3000` thay vì cổng mặc định `4310` (biến `PORT`).
3. Ghi giảm 10% cho đơn **từ 10 kg** thay vì **từ 5 kg**.
4. Ghi chỉ có 3 trạng thái thay vì 5 trạng thái (`received`, `washing`, `ready`, `delivered`, `cancelled`).
5. Ghi còn chức năng xuất CSV doanh thu cuối tháng (thực tế đã bị bỏ từ commit `e4b4927`).
6. Ghi lưu dữ liệu trong `data.json` thay vì SQLite `shop.db` (`DB_PATH`).
7. Không nêu yêu cầu Node.js `>=22.13.0`, React/Vite và cách chạy test.

---

## 9. Các thay đổi đã thực hiện theo từng Commit

Lịch sử 3 commit gốc (`450ca41`, `23a5bc9`, `e4b4927`) được giữ nguyên hoàn toàn. Các thay đổi mới:

### 1. Commit `8c1ec7c` — `fix: apply 10% discount for orders starting at 5kg` (Phiếu lỗi #7)
- **Cách tái hiện:** Nhập phiếu 5 kg Giặt sấy → Tạm tính hiện `90.000 đ` → bấm Lưu phiếu thì lưu thành `100.000 đ` (ảnh bằng chứng: `docs/evidence/bug-before-fix-preview.png`, `docs/evidence/bug-before-fix.png`).
- **Nguyên nhân:** Hàm `calc()` trong `server.js` dùng `if (weight > 5)` thay vì `if (weight >= 5)`, lệch với bảng giá quầy và frontend.
- **Đã sửa:** Đổi `weight > 5` → `weight >= 5` trong `server.js`; thêm regression test `test/discount.test.js` (chứng minh 3/5 test FAIL trước khi sửa, chuyển sang 5/5 PASS sau khi sửa); lưu ảnh sau sửa (`docs/evidence/bug-after-fix.png`, `docs/evidence/bug-after-fix-preview.png`).
- **Phiếu đã lưu sai trước đó (`#4 Chị Hạnh` = `100.000 đ`):** Không tự ý sửa dữ liệu lịch sử trong `shop.db`. Việc điều chỉnh giá hoặc hoàn tiền cho phiếu cũ do chủ tiệm (cô Ba) quyết định về mặt nghiệp vụ.

### 2. Commit `5e345c1` — `feat: add express laundry option` (Change Request: Giặt gấp)
- **Đã đổi:**
  - `server.js`: Migration thêm cột `express`, cập nhật `calc()` (+30% sau giảm giá), validate boolean cho `express`, hẹn trả trong ngày cho phiếu gấp, sắp xếp `ORDER BY express DESC, id DESC`, trả `express` trong JSON.
  - `src/App.jsx` & `src/style.css`: Thêm checkbox **Giặt gấp**, cập nhật tạm tính, hiển thị badge **GẤP** nổi bật và viền đỏ trên thẻ phiếu gấp.
  - `test/express.test.js`: Bộ test 9 case cho nghiệp vụ gấp, thứ tự danh sách, luồng trạng thái và migration DB cũ.
- **Bảo toàn dữ liệu cũ:** Đã backup `shop.db` trước triển khai (`backups/shop-backup-20261231-130134.db`), xác minh đọc bằng SQLite (7 phiếu), chạy thử migration trên bản sao trước rồi mới chạy trên `shop.db` thật. Đối chiếu 100% 7 phiếu cũ giữ nguyên giá và thông tin, `express = 0`.

### 3. Commit `40063d9` — `chore: address review findings for preview test, date consistency, and test script`
- **Đã đổi (theo quyết định sau Review độc lập Giai đoạn 5):**
  - Tách hàm thuần `calculatePreview` sang `src/preview.js`, dùng trực tiếp ở cả `src/App.jsx` và `test/express.test.js` (loại bỏ hàm copy-paste trong test).
  - Trong `server.js`, lưu `var today = day(0)` dùng chung cho `received_date` và `pickupDate` của đơn gấp để tránh lệch ngày qua ranh giới nửa đêm.
  - Thêm `"test": "node --test"` vào `package.json`.

---

## 10. Kết quả kiểm thử

- `npm test` (`node --test`): **14/14 PASS** (3 suites, 0 fail):
  - `test/discount.test.js`: 5/5 PASS (mốc 5 kg cả 3 dịch vụ, biên 4.9 kg và 6 kg).
  - `test/express.test.js`: 9/9 PASS (đơn gấp dưới 5 kg = `78.000`, đơn gấp 5 kg = `117.000`, đơn thường 5 kg = `90.000`, mặc định `express = false`, chặn sai kiểu `express` trả `400`, khớp `calculatePreview` FE với BE, thứ tự sắp xếp GẤP trước + reload giữ nguyên, luồng chuyển trạng thái, migration DB cũ & khởi động lại idempotent).
- `npm run build` (`vite build`): **PASS** (30 modules transformed, build sạch ra `dist/`).

---

## 11. Rủi ro và Nợ kỹ thuật (Chưa xử lý)

| Hạng mục | Vị trí | Lý do chưa xử lý | Rủi ro | Hướng xử lý tương lai |
|---|---|---|---|---|
| Nhân bản công thức tính giá giữa BE và FE | `server.js` (`calc`) & `src/preview.js` (`calculatePreview`) | Giữ phạm vi tối giản, tránh refactor kiến trúc lớn | Dễ lệch giá trở lại khi đổi bảng giá hoặc thêm khuyến mãi | Tách module dùng chung `shared/pricing.js` import cho cả BE và FE |
| Nhân bản test helper & hardcode cổng (`4397`–`4399`) | `test/discount.test.js`, `test/express.test.js` | Ngoài phạm vi tính năng | Có thể đụng cổng `EADDRINUSE` khi chạy song song trên CI | Tách `test/helpers/server.js` và dùng cổng động (`PORT=0`) |
| Thiếu `Content-Type` và `try/catch` khi `fetch` | `src/App.jsx` | Code gốc của dự án, chưa nằm trong yêu cầu | Khi mất mạng hoặc lỗi 5xx, UI không hiện thông báo thân thiện | Thêm `headers: {'content-type': 'application/json'}` và `try/catch` |
| Xử lý request body & validation nền của server | `server.js` (`body()`, `Number(b.weight)`) | Code gốc, không tự ý refactor ngoài phạm vi | Không giới hạn kích thước body; JSON hỏng bị nuốt thành `{}`; `weight: true` bị ép thành `1` | Giới hạn kích thước body, trả `400` khi JSON lỗi, kiểm tra `typeof` chặt chẽ |
| Bảo mật nền & Dead code | `server.js` (kiểm tra `..`, chưa có auth, comment `/api/export`) | Ứng dụng nội bộ đơn giản từ bản gốc | Kiểm tra path traversal sơ sài; ai truy cập được mạng nội bộ đều gọi được API | Dùng `path.resolve` kiểm tra tiền tố `dist/`; dọn code comment; bổ sung xác thực nếu mở ra mạng ngoài |
| Race condition migration đa tiến trình | `server.js` (`PRAGMA` + `ALTER TABLE`) | Quy mô hiện tại chỉ chạy 1 tiến trình SQLite | Nếu vô tình khởi chạy 2 server song song trên DB cũ có thể lỗi `SQLITE_BUSY` | Bọc transaction hoặc bắt riêng lỗi `duplicate column name` |
| Đơn gấp đã trả/huỷ vẫn đứng trên đơn thường đang chờ | `server.js` (`ORDER BY express DESC, id DESC`) | Khớp đúng spec đã duyệt | Ở chế độ xem "Tất cả", phiếu gấp cũ có thể che phiếu thường mới | Cân nhắc ưu tiên theo trạng thái chưa kết thúc hoặc mặc định lọc trạng thái đang làm |
| Dữ liệu seed mẫu Chị Hạnh ghi cứng `100000` | `server.js` (dòng seed) | Giữ nguyên dữ liệu gốc | DB tạo mới hoàn toàn sẽ seed phiếu mẫu Chị Hạnh với giá `100000` | Cập nhật dòng seed nếu chủ tiệm muốn bỏ kịch bản lỗi cũ |

---

## 12. Hướng dẫn Backup, Khôi phục và Rollback

### Backup Database
1. Dừng server `npm start` để đảm bảo SQLite không đang ghi dở.
2. Sao chép file `shop.db` (hoặc file tại `DB_PATH`) sang thư mục `backups/` kèm ngày giờ, ví dụ:
   ```powershell
   Copy-Item shop.db backups\shop-backup-YYYYMMDD-HHMMSS.db
   ```
   *(Lưu ý: `.gitignore` đã loại trừ `*.db`, tuyệt đối không commit file `.db` lên Git).*
3. Xác minh file backup mở đọc được bằng SQLite (`node:sqlite` với `{readOnly: true}`) và kiểm tra số dòng `SELECT COUNT(*) FROM orders`.

### Khôi phục (Restore) Database
1. Dừng server `npm start`.
2. Chép đè bản backup đã xác minh vào `shop.db`:
   ```powershell
   Copy-Item backups\shop-backup-YYYYMMDD-HHMMSS.db shop.db -Force
   ```
3. Khởi động lại `npm start` và kiểm tra danh sách phiếu trên giao diện.

### Rollback về phiên bản trước Change Request
1. Dừng server.
2. Quay lại commit Bug #7: `git checkout 8c1ec7c` (hoặc dùng `git revert` trên các commit sau `8c1ec7c` để giữ nguyên lịch sử).
3. Khôi phục `shop.db` từ bản backup trước migration (`backups/shop-backup-20261231-130134.db`).
4. Chạy lại `npm run build` và `npm start`.

---

## 13. Lưu ý cho người tiếp nhận & Hướng phát triển tiếp

- **Bắt buộc chạy `npm run build` sau mỗi lần sửa frontend (`src/`)** trước khi chạy `npm start`, vì `server.js` phục vụ file tĩnh từ `dist/` (và `dist/` không nằm trong Git).
- **Việc ưu tiên tiếp theo:**
  1. Tách module tính giá dùng chung `shared/pricing.js` để loại bỏ hoàn toàn rủi ro lệch giá FE/BE.
  2. Tính năng **In phiếu** (mục còn lại từ README gốc chưa được triển khai).
  3. Bổ sung lọc/sắp xếp tách biệt đơn đang làm và đơn đã trả/huỷ.
  4. Xác nhận với chủ tiệm phương án xử lý phiếu lịch sử `#4 Chị Hạnh` (`100.000 đ`).
