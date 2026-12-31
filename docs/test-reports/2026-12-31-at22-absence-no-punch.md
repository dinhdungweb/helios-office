# AT-22 · Đơn vắng mặt một giờ không có chốt

Ngày 31/12/2026, đối chiếu AT-11, AT-22 và LV-17 bằng ca 08h–17h nghỉ trưa 12h–13h. Ca chuẩn 480 phút. Đơn 08h–09h đã duyệt có tính công và không yêu cầu chốt.

## 1Office Trial trên Chrome

Chỉ tính lại bảng 553 tháng 12/2026, một hồ sơ QA_AT27_CTRL_1212. Ngày thử 29/12 dùng lịch 1104, ca JGA và đơn 344 với lý do Gặp khách hàng. Giữ nguyên công thức và cấu hình phạt.

| Trạng thái | Ô ngày 29 | Giờ được tính | Phút muộn / sớm | Tiền phạt |
| --- | --- | --- | --- | --- |
| Chỉ duyệt lịch | x | 0 | 0 / 0 | 0 ₫ |
| Duyệt đủ hai bước của đơn | 0.125V | 1 | 0 / 0 | 0 ₫ |
| Hoàn duyệt đơn, giữ lịch | x | 0 | 0 / 0 | 0 ₫ |
| Hoàn duyệt cả lịch | 0 | 0 | 0 / 0 | 0 ₫ |

Thẻ Tiến trình tính công ghi 0,125 công. Thẻ Chốt vân tay báo “Không có chốt nào”. Thẻ Phạt báo “Không bị phạt”. Khi hoàn duyệt xong cả hai bản ghi, bảng tính đạt 100% và toàn bộ 95 cột khớp với trước khi tạo lịch. Hoàn duyệt trên Trial đưa bản ghi về Chờ duyệt.

## HOFF

Tái hiện bằng bản sao dữ liệu QA đã dọn trong [lượt thử tám loại đơn](2026-12-31-at24-production.md), dùng bộ tính và công thức của bản a4422e2 trong bộ nhớ. Trước sửa, điểm cuối 09h của đơn bị dùng như giờ ra khi tính vi phạm. Từ 09h tới 17h trừ nghỉ trưa còn 420 phút. Bảng tháng ghi một lần về sớm, tiền phạt về sớm và tổng tiền phạt đều bằng 0 ₫ trên mẫu đang dùng.

Chỉ dùng khoảng giờ được duyệt để tính thời gian hưởng công nếu không có chốt. Giữ cách xử lý chốt thật, giờ HR sửa, đơn yêu cầu chốt, lịch tự động, công tác và ngày lễ. Mẫu chuẩn dùng 60/480 = 0,125 công. Mẫu công ty làm tròn hai chữ số nên hiển thị 0,13 công. Không sửa mẫu hoặc chính sách.

| Tình huống sau sửa | Giờ | Công gốc | Số lần về sớm | Phút về sớm |
| --- | --- | --- | --- | --- |
| Đơn 08h–09h, trống hai chốt | 1 | 0,125 | 0 | 0 |
| Cùng đơn, có chốt thật 08h và 09h | 1 | 0,125 | 1 | 420 |

Để tránh kết luận từ mẫu có tiền phạt bằng 0, kiểm thử thêm công thức giả lập 2.000 ₫ mỗi phút về sớm. Kết quả tương ứng 0 ₫ và 840.000 ₫. Công thức này chỉ chạy trong kiểm thử, không lưu vào hệ thống.

Kiểm thử bao gồm đầu ca, giữa ca, cuối ca, ca chia đoạn, giao giờ nghỉ trưa, tính theo giây, một chốt, giờ chỉnh tay và công thức ca, ngày, tháng. Kiểm thử tích hợp dùng PostgreSQL tạm kiểm tra cả thay đổi sau duyệt và hoàn trả khi hủy. 27 đơn và 30 lượt tính lại đều qua các bước kiểm tra trạng thái và nhật ký. Đã dọn cơ sở dữ liệu thử.

Truy vấn chỉ đọc trên production trước phát hành tìm thấy 0 ngày có cờ vắng mặt, trống cả hai chốt và có phút muộn hoặc sớm. Không chạy tính lại hàng loạt.
