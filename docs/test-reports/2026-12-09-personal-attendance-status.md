# AT-03 — Bảng công cá nhân: ký hiệu và màu ngữ nghĩa (09/12/2026)

## Đối chiếu
- Safari production trước sửa Admin tại /user/attendance: 07/08 hiện X đỏ dù chưa tính, hôm nay0 viền cam, N xám, thống kê công lễ gộp nghỉ. Mã nguồn xác nhận leave chỉ P (không phân loại), late xanh kèm V.
- Safari Trial tại /user-board-attendance, vai trò cá nhân tháng12 thấy ngày qua màu vàng, hôm nay xanh dương/nền nhạt, tương lai xám; tài khoản thử không có kết quả khác 0. Hai ảnh SRG user cung cấp minh họa 8P, 8ONL, 8L, 6.5V, 8V, N và giờ đỏ. Không sao chép giao diện/nhận diện; giữ UI Helios, banner thiết bị/chấm công, popup, tháng.

## Sửa
- /attendance/me bổ sung metadata nghỉ từ adjustment leave chưa revoke và request approved đúng employeeId, không lộ mô tả đơn; mã ONL từ code online/onl/work_online/remote_work hoặc tên danh mục chính xác, không suy diễn từ mô tả. KL nếu không hưởng lương, P phép năm, mã loại khác theo dữ liệu. Không tạo danh mục online giả; nếu chưa cấu hình loại online có lương thì cần nghiệp vụ HR cấu hình đúng. Không thay guard/API route/schema/engine tính công hoặc quyền.
- Ngày đã có kết quả hiển thị giờ thực và phần nghỉ hưởng theo định mức ca (không hardcode 8); tránh đếm trùng giờ; V cho thiếu chấm/vắng hoặc đơn vắng mặt, không gắn V chỉ vì đi muộn. Đi muộn/về sớm đỏ; vắng/thiếu giờ vàng cam, V đủ giờ xanh; nghỉ lễ đỏ L; ngày nghỉ qua N xanh; hôm nay xanh dương khi chưa đủ dữ liệu, tương lai xám. Ngày chưa tính 0 vàng, không giả là vắng. Giờ chấm và tên ca tách dòng, ký hiệu có aria/tooltip/legend; chi tiết nghỉ ghi loại và hưởng lương.
- Thống kê tách công lễ, nghỉ có lương, nghỉ không lương; tổng công/giờ hưởng từ kết quả công, giữ giờ làm thực tính riêng. Không sửa logic khóa/sửa tay/tính lương.
- GitNexus ảnh hưởng: findMyDays 1 caller/0 flow LOW, buildAttendanceDays 2/1 LOW, AttendanceDayCell 1/2 LOW, AttendanceDetailDialog 1/2 LOW, AttendanceBoard 2/2 LOW, AttendanceStatsPanel 2/3 HIGH đã cảnh báo; thay đổi chỉ trình bày/đọc dữ liệu.

## Kiểm thử
57 test API/5 suite (engine, bảng quản trị, service cá nhân, leave helper), 28 UI policy (7 mới), typecheck API/web, ESLint tệp, audit strict 0 lỗi. Web webpack build đạt; Safari local khanglm tháng12 thấy ×V vàng, N xanh, hôm nay nền xanh, tương lai xám, ngày chưa tính 0 vàng. Tháng11 ngày26 có 8P xanh, popup Phép năm/1 công có lương, tổng 3,75 công và 30 giờ (2,75 công làm/22 giờ + 1 công nghỉ/8 giờ); ngày19/24 đỏ, 20 8V xanh. Sửa thêm không tô đỏ giờ ca dự kiến khi chưa có giờ chấm, popup tổng hưởng công. KL/ONL/L kiểm thử đơn vị, chưa có dữ liệu trình duyệt để xác minh. Không ghi production, không đăng ký thiết bị/xác nhận công.

- Bổ sung hồi quy ONL: công hưởng do online tách khỏi công nghỉ có lương/quỹ phép hiển thị, giữ tổng công và giờ. Không thay ledger. 29 UI policy (8 test mới).
