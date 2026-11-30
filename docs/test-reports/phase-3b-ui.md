# Kiểm thử giao diện Phase 3b

Ngày 30/11/2026. **25 PASS · 1 FAIL · 0 KHÔNG THỬ ĐƯỢC** trên 26 bước A1–D3. Một lỗi nhẹ ở bộ lọc loại đơn cần được xem xét trước khi xác nhận gate giao diện.

## Môi trường

- GitHub `main` tại `d377b58` (merge PR #6). Google Chrome 158.0.8127.89 trên macOS ARM64, chạy headless bằng Playwright.
- Desktop 1440 × 960. C6 và D3 thử thêm ở mobile 390 × 844.
- Web `:3100`, API `:4100`, DB `helios_task10`, Redis DB 10, Keycloak realm `helios-office-task10` và MinIO. Health báo database, Redis và worker đều `up`. Đã áp migration `20261127010000_request_attendance` và `20261130010000_delegation_overdue`, seed rồi khởi động lại cả ba tiến trình.
- Dữ liệu thử gồm Khang có quản lý trực tiếp là Hải Anh, ca QA-HC 08:00–17:00 và QA-PM 13:00–22:00, log công mẫu, quỹ phép năm và người nhận uỷ quyền `baominh` đã có hồ sơ thử. Tài khoản `admin` giữ nguyên, hồ sơ `emp-001` không được gắn tài khoản.
- Chrome ghi lại lỗi console, lỗi JavaScript và phản hồi HTTP 4xx/5xx bất ngờ ở phía trình duyệt. Không ghi nhận lỗi thuộc các nhóm này trong lượt kiểm tra. Có cảnh báo Next.js về `scroll-behavior: smooth` khi điều hướng. Các thông báo chặn dữ liệu không hợp lệ dưới đây là kết quả mong đợi.

## Kết quả

| Mã | Kết quả | Quan sát |
|---|---|---|
| A1 | PASS | `VM-2026-000008` lưu nháp loại Việc công ty. Chi tiết hiện 14:00–16:00 và 2 giờ. |
| A2 | PASS | Sửa giờ kết thúc thành 16:30, gửi duyệt. Tab Quy trình duyệt ghi Nguyễn Hải Anh ở bước quản lý trực tiếp. |
| A3 | PASS | Ngày Chủ nhật 29/11 báo không có ca làm việc. |
| A4 | PASS | Ca và loại ngày làm thêm tự điền. Khoảng 18:00–21:00 hiện 3 giờ và gửi được `LT-2026-000009`. |
| A5 | PASS | Khoảng 16:00–19:00 bị chặn với lý do trùng ca QA-HC 08:00–17:00. |
| A6 | PASS | Với dữ liệu công đã tổng hợp, ô Đã ghi nhận hiện 08:00 và 15:00. Chỉ nhập giờ ra 17:00 vẫn gửi được `GT-2026-000017`. |
| A7 | PASS | Để trống hai giờ hiện “Hãy nhập giờ vào, giờ ra hoặc cả hai cần giải trình.” Trình duyệt chặn ngày tương lai bằng giới hạn của ô ngày. |
| A8 | PASS | Ca hiện tại tự điền QA-HC. Chọn QA-PM và gửi `DC-2026-000010`, tiêu đề “Đổi ca QA-HC → QA-PM”. |
| A9 | PASS | Ngày làm việc cuối 30/12 hiện 30 ngày báo trước. Đơn có lý do và bàn giao gửi được (`TV-2026-000011`). |
| A10 | PASS | Hải Anh duyệt đủ bốn đơn. Đối chiếu bảng công và phân ca bằng `admin` vì Hải Anh không có quyền xem bảng công của Khang trong dữ liệu seed. Ngày 26/11 ghi 450 phút làm việc (7,5 giờ, gồm 2,5 giờ Việc công ty), 25/11 ghi 180 phút OT, 24/11 ghi 08:00–17:00 và 1 công, 01/12 hiện ca QA-PM. |
| B1 | PASS | Hải Anh gõ hai ký tự, chọn nhân sự thử, lưu uỷ quyền trong ngày và thấy “Đang hiệu lực”. |
| B2 | PASS | Trùng thời gian bị chặn kèm khoảng ngày. Tự chọn Nguyễn Hải Anh và lưu hiện “Không uỷ quyền cho chính mình.” |
| B3 | PASS | Người nhận thấy `NP-2026-000018` trong hộp duyệt. Tab Quy trình duyệt hiện “duyệt thay cho Nguyễn Hải Anh”. Người nhận duyệt được. |
| B4 | PASS | Kết thúc sớm hiển thị đúng trạng thái. Đơn mới `NP-2026-000013` chỉ đến Hải Anh trong hai người đã kiểm tra. |
| B5 | PASS | Trang cảnh báo tải được. Không có nút Duyệt/Gán trong bảng cảnh báo. Liên kết mở đúng `TV-2026-000011`. Lúc đối chiếu có 8 đơn chờ duyệt và 2 mục rà soát (1 đơn, 1 mục tổng hợp cấu hình). |
| B6 | PASS | Tải hai PDF vào node Email và mở lại thấy đủ file. Thử thêm node Email mới vào quy trình đã lưu, cấu hình, đính kèm một PDF, lưu nháp và mở lại thấy file. Ở quy trình chưa lưu, ô file bị khoá và hiện hướng dẫn lưu trước. |
| C1 | PASS | `CT-2026-000014` gửi được, chi tiết chỉ có hai dòng 27/11 từ 13:00 và 30/11 cả ngày, bỏ 28–29/11. Hiện nơi đến, mục đích và chi phí 1.500.000 đ. |
| C2 | PASS | Khoảng 28–29/11 bị chặn với thông báo không có ngày làm việc. |
| C3 | PASS | Gõ đơn giá `18.500.000`, số lượng 2 và hạng mục thứ hai 500.000 đ. Tổng 37.500.000 đ; hai dòng và tổng vẫn hiện ở chi tiết `DX-2026-000015`. |
| C4 | PASS | Thanh toán thiếu người nhận bị chặn với thông báo cần ghi người hoặc đơn vị nhận tiền. |
| C5 | PASS | Hải Anh duyệt công tác. Bảng công và DB ghi 27/11 từ 13:00 được 240 phút, 0,5 công; 30/11 được 480 phút, 1 công. |
| C6 | PASS | Khang thấy lịch phòng Bán hàng online, có P/CT/V và kiểu viền đứt cho đơn chờ duyệt. Bấm ô mở đúng đơn, chuyển được tháng trước/sau, cuộn ngang được ở 390 px. |
| C7 | PASS | Admin thấy ô Phòng ban, đổi phòng và URL cập nhật theo phòng đã chọn. |
| D1 | PASS | Hải Anh duyệt `NP-2026-000020`; Khang nhận thông báo duyệt qua chuông. Sổ quỹ ghi dùng 1 ngày; công 23/11 có trạng thái nghỉ phép và 1 công nghỉ có lương. |
| D2 | FAIL | Lọc trạng thái và lọc đơn xin nghỉ hoạt động. Đã kiểm tra đính kèm – tải file MinIO, quyền người theo dõi, chuyển tiếp và duyệt lô 2/2. Bộ lọc loại đơn thiếu bảy loại Phase 3b (lỗi bên dưới). |
| D3 | PASS | Từ Tạo nhanh → Đơn từ, cả 8 mục mở đúng form trên desktop và mobile 390 px. |

## Lỗi tái hiện

### D2 · Nhẹ · Bộ lọc loại đơn thiếu bảy loại Phase 3b

- **Tài khoản** `khanglm`.
- **Tái hiện** Đăng nhập → Đơn từ → Danh sách đơn → mở ô **Lọc theo loại đơn**.
- **Thực tế** Chrome đọc được đúng hai tuỳ chọn là “Mọi loại đơn” và “Đơn xin nghỉ”. Các đơn công tác, đề xuất, vắng mặt và các loại mới khác có dữ liệu trong danh sách nhưng không thể chọn riêng từ ô lọc.
- **Mong đợi** Có tuỳ chọn lọc cho cả 8 loại đơn hiện có.
- **Console / Network** Không có lỗi console, lỗi JavaScript hay HTTP 4xx/5xx ngoài dự kiến ở bước tái hiện. Trang danh sách tải HTTP 200.
- [Ảnh chụp Chrome tại bộ lọc](phase-3b-ui/d2-bo-loc-loai-don.png).
