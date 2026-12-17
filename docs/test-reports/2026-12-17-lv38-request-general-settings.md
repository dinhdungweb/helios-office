# LV-38 · Cài đặt chung của Đơn từ

Ngày 17/12/2026. Đối chiếu 1Office Trial (chỉ xem, không lưu dữ liệu). Kiểm tra trên DB QA và Chrome. Chưa kiểm tra production.

## Đã làm

- **Trang Cài đặt chung** (`/user/requests/settings/general`, thay `/user/requests/settings/overtime-policy`): 10 loại đơn theo thứ tự, tên và chú thích của Trial. Tắt "Sử dụng đơn …" thì các dòng con ẩn. Có "Lịch sử hoạt động".
- **Từng loại đơn**: bật tắt, số ngày tối thiểu và tối đa, bắt buộc mô tả, chặn khi nghỉ dài hạn. API kiểm tra khi tạo, sửa và gửi. Mô tả chỉ kiểm tra khi gửi, lưu nháp thì không.
- **Loại đơn bị tắt** không còn trong menu tạo nhanh, danh sách tạo hộ và trang tạo đơn. Đơn đã gửi vẫn duyệt bình thường.
- **Giới hạn làm thêm** theo phòng ban, lấy phòng ban cấp trên gần nhất nếu chưa thiết lập. Tách Giờ/ngày thường và Giờ/ngày nghỉ tuần.
- **Đơn tăng ca**: bốn kiểu yêu cầu chốt. Cộng dồn vào giới hạn làm thêm khi bật.
- **Chặn sửa đơn quá hạn** cho đơn bị trả lại.
- Không có migration. Giới hạn đã lưu trước đây được đọc thành dòng "Toàn công ty".

## Thay đổi so với trước

- Đơn tăng ca không còn bị chặn khi vượt giới hạn làm thêm, như Trial.
- API nay bắt buộc mô tả với các đơn mà form vốn đã bắt buộc: vắng mặt, làm thêm, đổi ca, đăng ký ca, công tác, chế độ, thôi việc. Tắt được trong cài đặt.

## Kết quả

- 2.096 test đơn vị, 119 e2e, 113 test giao diện đạt. Build web đạt, `audit:features --strict` không lỗi.
- DB QA: tắt loại đơn; tối đa 0 và 1 ngày; gửi nháp thiếu mô tả hoặc quá hạn; sửa đơn bị trả lại; nghỉ ốm đau và nghỉ không lương bị chặn, nghỉ thai sản không; giới hạn 2 giờ ngày thường và 8 giờ ngày nghỉ; bốn kiểu chốt của đơn tăng ca; hai lần lưu cùng lúc.
- Chrome: chọn phòng ban, lưu, tải lại, xem lịch sử, tắt đơn vắng mặt, báo lỗi số ngày tối thiểu, khóa ô Yêu cầu chốt của đơn tăng ca.
- Dữ liệu thử đã xóa, cài đặt QA về mặc định.

## Giới hạn

- Các cài đặt đổi cách tính công và cách duyệt chuyển sang LV-40, chưa hiện trên trang.
- Số ngày tối thiểu bằng 0 coi như không giới hạn. Ngày lễ tính theo Giờ/ngày nghỉ tuần. Hai điểm này chưa đo được trên Trial.
- Đơn checkin/out: Trial ghi cài 3 ngày thì tạo "trước ngày 04/07" cho ngày 01/07. Helios cho tạo hết ngày 04/07, cùng cách tính với các đơn khác.
- Đơn thôi việc vẫn không nhận ngày làm việc cuối trước hôm nay, dù cài số ngày tối đa lớn hơn.
