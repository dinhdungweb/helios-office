# LV-34 · Lý do làm thêm và yêu cầu chốt theo cấu hình

Ngày 17/12/2026. Đối chiếu 1Office Trial (chỉ xem, không lưu dữ liệu). Kiểm tra trên DB QA và Chrome. Chưa kiểm tra production.

## Đã làm

- **Danh mục → Lý do làm thêm** (`/user/requests/settings/overtime-reasons`): bảng, form, chú thích và menu chuột phải theo Trial. Xóa là xóa mềm, tên dùng lại được. Sửa và xóa kiểm tra phiên bản.
- **Cài đặt chung → Đơn làm thêm** (`/user/requests/settings/overtime-policy`): "Bắt buộc chọn lý do khi tạo đơn làm thêm", "Đơn làm thêm yêu cầu chốt". Hạn mức nhập bằng giờ, lưu bằng phút như cũ.
- **Form đơn làm thêm**: ô Chốt lấy giá trị mặc định hoặc bị khóa theo cài đặt. API tính lại, không tin giá trị từ trình duyệt.
- Migration `20261217210000_lv34_overtime_reason_catalog` chỉ thêm cột. Chưa cài đặt gì thì đơn hoạt động như trước.

| Kiểu | Để trống | Chọn Không | Lý do yêu cầu chốt | Lý do không yêu cầu chốt |
|---|---|---|---|---|
| Có chốt vân tay | Có | Không | Có | Theo ô Chốt |
| Không cần chốt vân tay | Không | Không | Có | Theo ô Chốt |
| Chốt bắt buộc phải có | Có | Có | Có | Có |
| Chốt không bắt buộc có | Không | Không | Không | Không |
| Chốt vân tay theo lý do làm thêm | Chặn | Chặn | Có | Không |

## Kết quả

- 2.079 test đơn vị, 119 e2e, 113 test giao diện đạt. Build web đạt, `audit:features --strict` không lỗi.
- DB QA: đúng bảng trên. Đơn 18:00–20:00 với khoảng nghỉ 19:00–19:30 tính 90 phút. Hai người sửa cùng một phiên bản thì người sau bị chặn. Lý do đã xóa không dùng được cho đơn mới.
- Chrome: tạo, sửa, nhân bản, lịch sử, xóa lý do; lưu cài đặt; form đơn thiếu lý do bị chặn; chọn lý do thì Chốt thành Có và bị khóa; kiểu "Có chốt vân tay" đổi được sang Không.
- Lỗi tìm ra khi thử Chrome, đã sửa: danh sách của ô chọn trên trang cài đặt mở ra ngoài màn hình.

## Giới hạn

- Đơn tăng ca không theo các quy tắc này.
- Khi kiểu là "Không cần chốt vân tay" mà lý do yêu cầu chốt, Helios đặt Chốt là Có. Chưa đo trường hợp này trên Trial.
- Các cài đặt chung khác của Đơn từ tách sang LV-38. Quỹ nghỉ bù nhiều tháng và chốt qua ngày tách sang LV-39 vì Trial chưa có dữ liệu để so.
