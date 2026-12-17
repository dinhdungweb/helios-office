# Chấm công, kiểm tra phân quyền ngày 17/12/2026

Bổ sung cho [lượt đối chiếu Excel và giao diện](2026-12-17-at32-39-trial.md). Chrome HELIOSOFFICIAL dùng cho Trial quản trị và Helios QA. Dùng phiên Chrome Dương riêng cho tài khoản BASIC, tránh ghi đè phiên quản trị.

## Quyền trên Trial

Mở lại riêng QA 13155, đổi mật khẩu tạm qua Thay đổi mật khẩu, không chọn Gửi mật khẩu, không đổi nhóm. Thử trực tiếp các địa chỉ lấy từ menu quản trị. Trial từ chối truy cập Máy chấm, Ngày nghỉ, Công ăn, Tự động chấm công, Báo cáo và chi tiết Báo cáo về sớm. Cài đặt phép từ chối thực hiện thao tác. Đóng phiên thử, khóa lại, tìm riêng tài khoản thấy 0 đang hoạt động và 1 đã khóa. Đối soát trước và sau ghi chưa có ngày bắt đầu tính tiền, dự tính tháng này 0.

## Thay đổi và kết quả

| Mục | Kết quả |
| --- | --- |
| AT-32 | Tính số log, số người và lọc theo nhân viên trong phạm vi dữ liệu trước khi nhóm theo máy, cho cả danh sách, chi tiết và Excel. Thử PGlite 1 máy 4 log 3 người. Toàn công ty 4/3, phòng ban 3/2, cá nhân 2/1, một phòng khác cộng một nhân viên chỉ định 2/2. |
| AT-34 | Tách quyền xem, sửa từng hồ sơ và xem lịch sử nhập. Kiểm thử người đọc toàn công ty chỉ sửa được hai trong ba hồ sơ thuộc phạm vi quản lý. Người chỉ có quyền xem không mở lịch sử nhập hoặc sửa. |
| AT-35 | Chỉ hiện lối vào cấu hình từ bảng phép với quyền quản lý toàn công ty. Kiểm thử API đọc và lưu với quyền phép và quyền xem đơn. Đối chiếu ba cấu hình gốc trên Trial, không thay đổi chính sách chung. |
| AT-37 | Mẫu 552 chuyển sang Công ăn làm thêm trở về bảng mặc định, chọn mẫu qua Xem theo trở về theo ca. Chrome QA xác nhận cả hai URL. Bổ sung API bảng công ty cho môi trường thử. Tháng 12 có 1 dòng, tổng hợp 1 với giá trị 0, làm thêm 0. Chọn lại mẫu thấy ngày 10 và tổng đều 1 với giá trị 0, công chuẩn 2. Xuất lại cả ba tệp bằng Chrome, so với ba bản Trial cùng mã QA_AT26_IMPORT_1212_A. Khớp giá trị và kiểu 333/333 ô, 111/111 độ rộng cột. |
| AT-38 | Tạo lịch 335 ngày 23–24/11/2026 cho QA_AT27_CTRL_1212. Trial từ 172 lên 173 bản ghi. Bấm ngày bắt đầu còn một lịch, bấm kết thúc thay điều kiện liên kết trước. QA giữ các điều kiện tự nhập. Xuất Trial tác vụ 2377 rồi xóa đúng lịch đã được cho phép, bảng lọc không còn kết quả. ExcelJS đối chiếu 8 tiêu đề và dòng dữ liệu, khác ô F2 và độ rộng cột F. Trial bỏ trống phòng ban, Helios có tên phòng từ hồ sơ QA. Giữ thông tin có thật của Helios. |
| AT-39 | Hộp người xem báo cáo về sớm 620 × 312 px. Trial có Nhân sự, Phòng ban, Vị trí, Chức vụ, Quyền, nhóm tương đối, cặp phòng và vị trí, giám sát. Tất cả bị khóa khi chọn vị trí cùng phòng ban. Thử trên Trial rồi đóng không lưu. Helios chọn nhóm từ danh sách, lưu, mở lại từ chi tiết thấy đúng nhãn. Chỉ quản trị hoặc quyền thiết lập toàn công ty sửa được danh sách. Người đọc chỉ thấy quyền của mình. |

## Kiểm tra dữ liệu Helios

PGlite và Prisma chạy bộ dữ liệu riêng. Báo cáo thời gian làm việc có 224 người. Vị trí cùng phòng ban thu hẹp kết quả và bộ lọc còn một phòng, một người. Hai dạng cặp vị trí và phòng ban chỉ định ai được xem, vẫn áp dụng phạm vi dữ liệu gốc. Sau khi chuyển phòng, tài khoản mất quyền theo cặp, danh sách ẩn báo cáo và chi tiết trả 403. Cấp trực tiếp lại xem được. Bảng mới AttendanceReportViewerGroup lưu khóa nhóm, ghi nhật ký cùng giao dịch với người xem trực tiếp. Bộ kiểm thử attendance-six-permissions.spec.ts kiểm tra 17 tình huống bằng guard và service, gồm quyền bị từ chối và quyền hợp lệ.

## Phạm vi còn mở

Tài khoản BASIC không vào được phân hệ nên không đo được kết quả dương của từng nhóm tương đối trên Trial. Quy tắc biên dùng chung với bảng chấm công Helios, giao với phạm vi dữ liệu được cấp. Không thay quyền người dùng thật, không sửa cấu hình chung Trial. Chưa có thiết bị thật và bảng HR chốt để đối soát tháng. Không suy ra khớp toàn bộ dữ liệu từ so sánh tiêu đề hoặc các báo cáo trống.
