# AU-05 · Tài khoản lấy liên hệ từ hồ sơ — 28/12/2026

## Lỗi

- Hồ sơ nhập từ file ghi email vào ô Email cá nhân, còn cấp tài khoản chỉ lấy email công việc, nên tài khoản không có email.
- Trang sửa và chi tiết tài khoản hiện số điện thoại tự sinh; Quê quán và Ngày sinh luôn trống.

## Đối chiếu 1Office Trial

- Hồ sơ chỉ có một ô Email (nhập được nhiều email), không tách cá nhân và công việc.
- Hồ sơ QA 13155, tài khoản 8129: nhập email, điện thoại, ngày sinh ở hồ sơ thì trang tài khoản hiện ngay ba giá trị đó; trống hiện "--". Ô Nguyên quán không chọn được giá trị thử nên chưa kiểm tra riêng Quê quán.
- Form Sửa tài khoản: Email, Quê quán, Điện thoại, Ngày sinh bị khóa; hồ sơ trống thì ô để trống.
- Hồ sơ QA 13156 lưu được cùng email với 13155 (khác chữ hoa/thường): Trial cho trùng email.
- Đã xóa các giá trị thử ở cả hai hồ sơ.

## Thay đổi

- Email khi cấp tài khoản: email công việc, rồi email cá nhân của hồ sơ; hồ sơ có nhiều email thì lấy email hợp lệ đầu tiên. API tự lấy từ hồ sơ, web không gửi kèm nữa.
- Email hồ sơ đang thuộc tài khoản khác (kể cả đã đóng, không phân biệt hoa thường, kể cả chỉ còn trong Keycloak): vẫn cấp tài khoản, để trống email và báo rõ lý do chưa gửi thông tin đăng nhập. Email gửi thẳng qua API mà trùng thì vẫn báo lỗi.
- Trang sửa, chi tiết, danh sách và file xuất: email lấy của tài khoản, trống thì lấy của hồ sơ. Điện thoại, Quê quán, Ngày sinh lấy từ hồ sơ, không có thì để trống. Bỏ số điện thoại tự sinh.

## Khác Trial

Email tài khoản trong Helios vẫn là duy nhất vì dùng cho đặt lại mật khẩu và Keycloak.

## Kiểm tra

- API: tsc, build, Jest 2.753/2.753, E2E 164/164.
- Web: tsc, build, ESLint 0 lỗi, UI policy 221/221; `audit:features --strict` đạt.
- Chrome, trang tạm với dữ liệu mẫu: form sửa khi có và không có dữ liệu, trang chi tiết khi có dữ liệu.
- Chưa cấp thử tài khoản qua giao diện với Keycloak thật.
