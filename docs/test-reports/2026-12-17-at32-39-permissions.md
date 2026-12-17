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

## AT-39 · Kiểm tra bổ sung trên Chrome sau khi phân quyền

- Đối chiếu lại danh sách và 10 trang chi tiết. Cùng thứ tự 10 tên, tiêu đề kỳ và điểm xuất. Cột nghỉ phép, vắng mặt theo danh mục. Bảng không có dữ liệu không dùng làm bằng chứng khớp từng cột.
- QA dùng Nest với PermissionGuard và DataScopeService thật, thay phần xác thực bằng tài khoản thử trong DB riêng. Người chỉ đọc thấy 8/10 mục, không được đổi người xem. Hai API bị chặn trả 403, mở URL chi tiết về sớm qua web trả 404, không có nút xuất. Excel thời gian làm việc chỉ có một người đúng phạm vi, khớp 10 tiêu đề. Hai cột tên và phòng ban tự co theo dữ liệu. Nhóm vị trí tương đối không có chi nhánh phù hợp trả 0 phòng ban.
- Trial, phòng QA 7596 tháng 12 có 7 nhân viên và 1 dòng tổng. Mẫu 552 xác nhận 8 giờ và hai mẫu 555, 556 cùng xác nhận 44 giờ của một người. QA nhập 8 và 44 giờ ở cấp dữ liệu ngày để kiểm tra tổng hợp, chia 44 thành 5 ngày 8 giờ và 1 ngày 4 giờ. Không dùng để kết luận khớp giờ vào ra từng ngày. Nhân viên QA_AT27_DEPT_560 dùng 42 giờ làm thêm, công thức nhân đôi thành 84, cộng 8 thành 92 giờ. Tổng phòng 144 giờ làm, 84 giờ làm thêm ở cả hai bên.
- Lần xuất đầu sáu STT khác nhau do PostgreSQL xếp chữ số trước dấu gạch dưới. Sắp mã theo tiếng Việt trong từng phòng trước khi chia trang ở API. Mở lại bộ lọc trên Chrome, so hai Excel 10 hàng × 11 cột bằng ExcelJS, khớp 110/110 ô theo vị trí, giá trị và kiểu, 11/11 độ rộng cột.
- Trial 91 và 184 dòng có Hiện tất cả. 1.977, 1.983, 1.984 và 3.001 dòng không thấy nút. Mốc 1.000 là lựa chọn tạm của Helios, chưa xác nhận ngưỡng thực tế giữa các mẫu. QA 97 dòng mở đủ, bảng lớn từ 20 cuộn đến 260, Excel xuất 2.130 mã duy nhất và 3 dòng tổng phòng, 2 hàng tiêu đề. Không giới hạn tệp theo số dòng đang hiện.
