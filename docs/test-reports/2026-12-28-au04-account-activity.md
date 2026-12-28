# AU-04 · Lịch sử hoạt động của tài khoản — 28/12/2026

## Lỗi

Khung Lịch sử hoạt động ở trang chi tiết tài khoản hiện 5 dòng cố định cho mọi tài khoản, nút Xem thêm không làm gì. Nhật ký thật lại ghi IP nội bộ của máy chủ web và trình duyệt "node".

## Đối chiếu 1Office Trial (tài khoản QA 8129 và một tài khoản mẫu, chỉ xem)

- Mỗi lần hiện 10 dòng, có Xem thêm. Dòng gồm người làm, việc, giờ dạng `10:46 ng 28/12/2026`, chi tiết, IP, Trình duyệt.
- Câu chữ: đã tạo mới, đã kích hoạt tài khoản, đã khóa tài khoản, đã mở khóa tài khoản, đã thay đổi mật khẩu, đã cập nhật nhóm người dùng, đã sửa tài khoản.
- Phân quyền: Chi tiết mở hộp "Chi tiết quyền được phân" gồm Đối tượng, Quản lý, Xem, Tạo mới.

## Thay đổi

- API: `GET /account-access/accounts/:id/activity` (10 dòng, phân trang theo con trỏ) và `/activity/:auditId/permissions`, cùng quyền `system.accounts.manage`. Lần lưu không đổi gì thì không hiện. Khóa do nghỉ việc lấy từ nhật ký hồ sơ.
- Quyền tại một thời điểm dựng lại từ nhật ký tài khoản và nhật ký nhóm quyền; nhóm chưa từng có nhật ký thì dùng cấu hình hiện tại.
- Web gửi kèm IP và trình duyệt của người dùng cho các thao tác quản trị tài khoản, mật khẩu, 2FA, phiên. API chỉ tin khi có đúng `WEB_SERVICE_TOKEN`.

## Khác Trial

- Helios ghi thêm: đã buộc đăng xuất, đã đặt lại bảo mật 2 lớp, đã gửi email thông tin đăng nhập.
- Đổi nhóm từ form Sửa cũng hiện "đã cập nhật nhóm người dùng" vì nhật ký không phân biệt form nào.
- Dòng cũ không có IP và trình duyệt vì trước đây chưa ghi đúng.

## Kiểm tra

- Bài kiểm tra mới: câu chữ, bỏ dòng không đổi, phân trang 95 dòng không sót không lặp, chặn con trỏ của tài khoản khác, dựng lại quyền, chỉ tin IP khi có mã dịch vụ.
- Chạy API trên database QA local: 12 nhật ký ra 13 dòng, 2 trang, không lặp.
- Chrome, trang tạm với API giả: danh sách, Xem thêm, hộp Chi tiết quyền được phân, đóng bằng Escape.

## Bổ sung: thiết bị xác thực và token nhận thông báo

- Trial: tài khoản không có thiết bị (QA 8129) không có hai khung này; tài khoản có thiết bị hiện đủ mọi thiết bị.
- Trước đây Helios hiện 2 thiết bị và 2 token giả cho mọi tài khoản, chỉ lấy tối đa 2 thiết bị thật và ghép cả theo họ tên, nên người trùng tên có thể thấy thiết bị của nhau.
- Nay chỉ lấy thiết bị thật theo mã nhân sự, hiện đủ, phân biệt ios, android, web; không có thì ẩn khung, lỗi tải thì báo lỗi. Yêu cầu bị từ chối hiện "Đã từ chối".
- Bỏ bảng token vì Helios chưa có đăng ký thông báo đẩy (MB-02).
- Khác Trial: chấm Trạng thái ở Helios theo tình trạng xác thực, không phải đang đăng nhập.
