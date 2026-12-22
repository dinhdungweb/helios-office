# Chấm công và đơn từ · Đối chiếu tối 22 và sáng 23/12/2026

Đã mở 1Office Trial và Helios QA trong cùng hồ sơ Chrome HELIOSOFFICIAL. Chỉ xem và thao tác trên bản nháp tại Trial. Helios chạy web cục bộ, phiên quản trị giả lập, dịch vụ phép và nghỉ bù dùng PostgreSQL tạm. Màn hình máy chấm và lịch tự động dùng danh sách giả lập để kiểm tra bộ chọn. Kiểm tra quyền API riêng bằng HTTP. Chưa triển khai production.

## AT-32 và AT-38 · Chọn trường để export

Trên [Máy chấm](https://trial.1office.vn/apps/timekeep-attendance-machine) và [Tự động chấm công](https://trial.1office.vn/apps/timekeep-attendance-full), danh sách vẫn hiện cả trường đã chọn. Helios đã hỗ trợ bấm để bỏ, bấm lại để đưa xuống cuối và giữ menu mở. Hai danh sách lần lượt có 16 và 8 trường. Đã thử Số log, Bắt đầu, Kết thúc, tìm không dấu và phím Enter. Trial hiện có 13 máy và 172 lịch, chưa thể so cùng bộ dữ liệu 501 máy.

Trong [cấu hình ca](https://trial.1office.vn/settings/timekeep-attendance-attendance_manager), ca QA38POS2212 đang tắt. Kiểm thử Helios kết hợp các chốt Vào, Ra, Vào lúc 08h10, 09h30, 10h00 và giải trình lúc 11h40. Kết quả giữ 4 chốt và giờ ra 11h40. Chưa có ca Trial đang hoạt động với cùng tổ hợp để xác nhận.

## AT-34 và AT-35 · Lịch sử và điều kiện cộng phép

- Từ [chi tiết phép 13165](https://trial.1office.vn/apps/timekeep-furlough-furlough/detailperson?personnel_id=13165), nút Lịch sử cạnh Sửa phép mở nhật ký. Tab Lịch sử sử dụng vẫn riêng. Helios mở ngăn 450 px, chi tiết 808 px, hiển thị người sửa, thời gian, số lượng và ghi chú cũ, mới. Thử Escape đóng từng lớp. Dòng thâm niên 0,65 bị xóa hiện giá trị mới là hai dấu gạch. Import một phần không đánh dấu xóa các dòng không có trong tệp.
- API GET /leave-reports/:employeeId/edit-history phân trang 20 lượt, chỉ trả trường của biểu mẫu. Đã thử từ chối quyền chỉ đọc và nhân sự ngoài phạm vi quản lý. Dữ liệu cũ phụ thuộc nhật ký đã lưu.
- [Cài đặt phép](https://trial.1office.vn/settings/timekeep-furlough-settings-general) giải thích thời gian thực hiện hợp đồng tối thiểu được ưu tiên khi bật cộng ngay đầu hợp đồng. Kiểm thử Helios với ngày ký 10/01, chờ hai tháng, cấp ba ngày vào 10/03, tháng sau cấp một ngày vào 07/04. Khi bật nghỉ dài ngày trên Trial, hai ô ngưỡng ban đầu trống. Rời ô không báo lỗi ngay khi nhập 32 và 0. Chưa kiểm tra lúc lưu, giữ kiểm tra ngày hợp lệ ở Helios.
- Còn thiếu dữ liệu Trial đối chứng ca hỗn hợp cùng đổi hợp đồng giữa kỳ, chính sách ứng phép giao nhau, nghỉ 30 ngày và thâm niên. Chưa thay đổi chính sách dùng chung.

## AT-37 · Công ăn

[Bảng 552](https://trial.1office.vn/apps/timekeep-attendance-attendance?month=12&year=2026&view_id=552) ngày 10/12 có ca CA_C từ 22h đến 06h hôm sau, 8 giờ, 1 công, công thức suất ăn bằng 0. [Báo cáo công ăn](https://trial.1office.vn/apps/timekeep-attendance-meal?month=12&year=2026&view_id=552) ghi 1|0 và tổng 7|0. Đã thêm kiểm thử tách chỉ báo đi làm và số suất được tính. Chưa quan sát một lần sửa thực sự làm thay đổi suất ăn trên kỳ đã chốt.

## AT-39 · Báo cáo làm thêm

Hai báo cáo [đơn](https://trial.1office.vn/apps/timekeep-report-report/overtime) và [thực tế](https://trial.1office.vn/apps/timekeep-report-report/overtimereal) của nhóm QA_AT27_DEPT_560 trong kỳ 01–22/12 có cùng 11 dòng, tổng 288 giờ quy đổi. [Đơn 551](https://trial.1office.vn/apps/approval-overtime-overtime/view?ID=551) hiện Không duyệt. [Hồ sơ 13155](https://trial.1office.vn/apps/personnel-profile-profile/view?ID=13155) bắt đầu làm việc 01/01/2025.

Dùng đơn nghỉ bù từ 19h đến 19h45 ngày 30/12/2025, không yêu cầu chốt. Với nhân sự thử bắt đầu 01/01/2026, Helios lọc bỏ đơn kể cả khi duyệt. Khi đặt ngày vào làm như Trial, từ chối cho 0 dòng, duyệt cho 1 dòng 0,75 giờ ở cả hai báo cáo. Chưa giải thích được lần [đã duyệt nhưng không xuất hiện](2026-12-22-at32-39-trial-six.md). Không thêm ngoại lệ cho năm 2025.

## LV-41 · Quỹ nghỉ bù

[Nhân sự thử 13155](https://trial.1office.vn/apps/timekeep-furlough-compensatory/detailperson?personnel_id=13155) có bốn giao dịch gốc. So khớp trên Chrome 2 dòng năm, 13 dòng tháng từ 12/2025 đến 12/2026, tổng 131 ô gồm nhãn và trạng thái. Dư tháng 12/2026 từ 2,5 lên 3 giờ. Hai giờ từ năm trước đã hết hạn.

| Ngày | Giờ | Lý do | Hạn dùng |
|---|---:|---|---|
| 31/12/2025 | +2 | Thủ công | 31/03/2026 |
| 30/11/2026 | +2,5 | Thủ công | 31/03/2027 |
| 10/12/2026 | −0,75 | Thủ công | — |
| 13/12/2026 | +1,25 | Khác | 31/03/2027 |

Lịch sử có bảy cột. Ngày, số giờ, lý do và hạn dùng khớp 4/4. Ghi chú, người tạo và giờ tạo dùng dữ liệu QA riêng. Chuyển năm và hết hạn vẫn tham gia tính quỹ, không tạo dòng điều chỉnh giả. Tên người tạo giới hạn theo phạm vi xem.

Trong Tăng/giảm cá nhân, Kiểu mặc định trống, Lý do mặc định Thủ công. Sáu lựa chọn còn lại là Chấm công, Đơn nghỉ bù, Đơn vắng mặt, Đơn làm thêm, Đơn tăng ca và Khác. Lý do do người quản lý chọn không tự tạo đơn. Thử thiếu kiểu, sau đó tăng 0,5 giờ với lý do Đơn làm thêm. Tải lại cho đúng 5 giao dịch và 3,5 giờ. Chưa xác định cách ưu tiên khi nhóm ngày nghỉ giao nhau có quyền lợi khác nhau, giờ chạy chốt nền và cách đồng bộ lối tắt giữa thiết bị.

## Kiểm thử

- Kiểm tra kiểu web và API, 2.519 kiểm thử API, 160 kiểm thử HTTP và 208 kiểm thử web đạt. ESLint có 84 cảnh báo, 0 lỗi. Kiểm tra danh mục chức năng ở chế độ strict đạt.
- PostgreSQL mới chạy đủ migration, 17 đơn và 26 lượt tính công, kịch bản LV-41 và AT-39. Đã dừng máy chủ QA và dọn bốn cơ sở dữ liệu tạm.
- Không thay đổi schema. Giữ trạng thái partial cho cả bảy mục, AT-33 theo kế hoạch riêng.
