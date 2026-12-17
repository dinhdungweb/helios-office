# LV-37 · Quy tắc lý do xin nghỉ như 1Office

Ngày 17/12/2026. Đối chiếu Trial ở Cài đặt, Đơn từ, Danh mục, Lý do xin nghỉ và form Tạo mới đơn xin nghỉ. Trên Trial chỉ xem, không lưu gì.

## Ý nghĩa từng trường trên Trial

Lấy từ gợi ý [?] cạnh mỗi trường.

| Trường | Quy tắc |
|---|---|
| Được tạo trước | Số ngày tối thiểu từ lúc tạo đơn tới ngày bắt đầu nghỉ. Trống là không giới hạn |
| Tối đa/Tuần, Tháng, Quý, Năm | Số ngày nghỉ tối đa trong kỳ. Cài nhiều kỳ thì đơn phải thỏa tất cả |
| Phòng ban, Vị trí áp dụng | Trống là áp dụng toàn bộ |
| Người áp dụng | Luôn được dùng lý do, kể cả khi không thuộc phòng ban hoặc vị trí đã chọn |
| Đính kèm file | Bắt buộc thì người tạo phải đính kèm file |
| Dùng hết phép năm trước | Phải dùng hết số dư phép năm rồi mới được dùng lý do này. Không phải phép tồn của năm ngoái |
| Bỏ qua khi phép dư dưới | Còn ít phép hơn số này thì vẫn được tạo. Trống hoặc 0: còn phép là chặn |

## Cách Helios thực hiện

- Quy tắc được kiểm tra khi xem trước, khi lưu đơn và kiểm tra lại khi gửi duyệt. Bắt buộc đính kèm chỉ kiểm tra khi gửi, nên vẫn lưu nháp được.
- Hạn mức cộng các đơn cùng lý do đang chờ duyệt và đã duyệt. Tuần tính từ thứ Hai. Đơn qua hai kỳ được tách theo từng ngày. Có khóa theo nhân sự để hai đơn gửi cùng lúc không vượt hạn mức.
- Được tạo trước tính theo ngày Việt Nam. Đơn bị trả lại giữ ngày gửi lần đầu.
- Số dư phép năm không gồm phần được ứng trước.
- Form tạo đơn chỉ hiện lý do áp dụng cho người xin nghỉ, kèm dòng "Tối đa: 3 Ngày / Tháng" hoặc "Không giới hạn" như mẫu.
- Bảy lý do có sẵn không xóa được, chỉ chuyển sang Không hoạt động.

## Khác mẫu hoặc chưa xác minh

- Giữ năm trường riêng của Helios ở cuối form: Tối đa/Đơn, Trừ quỹ phép, Nghỉ tối thiểu, Áp dụng cho, Khi thử việc. Trường Áp dụng cho (giới tính) vẫn chỉ để hiển thị, chưa chặn đơn.
- Chỉ chọn Người áp dụng mà để trống phòng ban và vị trí: Helios chỉ cho những người đó dùng, giống Lý do vắng mặt. Chưa thử trường hợp này trên Trial.
- Câu báo lỗi do Helios tự viết vì không gửi đơn thử trên Trial.

## Kiểm tra

Trên QA local, Chrome, tài khoản quản trị còn 3 ngày phép năm:

| Tình huống | Kết quả |
|---|---|
| Lý do chỉ cho phòng khác | Không hiện trên form tạo đơn |
| Thêm đích danh người này | Hiện lại |
| Tạo trước 2 ngày, nghỉ ngay hôm nay | Bị chặn |
| Tối đa 1,5 ngày/tháng, xin 2 ngày | Bị chặn |
| Bắt buộc đính kèm, gửi không có file | Bị chặn, trang cuộn tới câu báo |
| Cùng đơn, có file | Gửi được |
| Đã có 1 ngày chờ duyệt, xin thêm 1 ngày | Bị chặn: đã dùng 1 ngày, đơn cần 1 ngày |
| Bật Dùng hết phép năm trước | Bị chặn: còn 3 ngày phép năm 2026 |
| Lịch sử | Ghi đúng trường đã đổi |
| Khung rộng 390px | Form không tràn ngang |

Tự động: 2053 API, 119 e2e, 111 ui-policy, typecheck API và web, audit strict.
