# AT-16 — Bảng chấm công quản trị theo Trial, 05/12/2026

Trang được chủ dự án xác nhận: `http://localhost:3000/user/attendance/timesheet`, vai trò Admin. Đây là bảng người × ngày toàn công ty; bảng công cá nhân `/user/attendance` không được sửa. Code đã áp vào source root chạy cổng3000 và giữ riêng trên nhánh `fix/AT-16-trial-timesheet` của worktree lv-ui. Chưa push/deploy VPS trong lượt này.

## Mẫu quan sát trực tiếp

Safari, `https://trial.1office.vn/apps/timekeep-attendance-attendance?view_id=41&month=12&year=2026`, bảng [GTV] HCM. Đã xem tab Bảng chấm công/Chi tiết bảng chấm công, lịch tháng, thanh tác vụ, phân trang30 người, cuộn ngang/cột cố định, popup ngày Nguyễn Sơn Hải01/12 và các tab Tổng hợp/Đơn từ/Chốt vân tay/Phạt/Tiến trình tính công. Chốt chỉ mở rồi hủy. Không tạo/sửa dữ liệu Trial.

## Bản sửa

- Tiêu đề có khoảng ngày; hai tab bảng/chi tiết, toolbar gọn và phân trang phía trên; lề16px, header hai tầng, hàng38px.
- Cố định STT/Mã NV/Họ tên/Phòng ban trên desktop, thêm Vị trí thật; bảng cuộn trong khung, điều chỉnh cột cố định trên màn hình nhỏ. Mặc định số công; ngày tương lai và trước ngày vào làm để trống, vắng dùng x; vẫn giữ V/S và tổng công thật.
- Lịch tháng và form sửa giờ/trạng thái dùng component chung. Tìm kiếm/phòng ban có cả trên mobile. Danh sách phòng ban lấy theo phạm vi bảng công và tháng, không phụ thuộc quyền quản trị cơ cấu và không giới hạn theo trang đang xem.
- Popup neo gần ô ngày, năm tab theo mẫu. Đơn liên quan dùng các adjustment thật với sourceRequestId; lịch sử sửa công vẫn có đường mở riêng. Không dùng adjustment từ đơn làm bản sửa tay đang áp dụng.
- Chốt/mở chốt, xác nhận/phản hồi, export, tính tháng, lịch sử và công chuẩn giữ API/guard/audit hiện có. Menu ngày tính lại chỉ đúng nhân sự/ngày được chọn; không tính cả công ty khi chọn một ô.
- API chỉ bổ sung position, employed, danh sách phòng ban theo scope và sourceRequestId. Không migration hoặc sửa công thức/totals/quyền.

## Safari localhost đã kiểm tra

- Admin, tháng12/2026:8 người, vị trí thật HR Executive/Sales Specialist; ngày trước vào làm và ngày tương lai trống. Tháng10/11 qua lịch tháng; active month và menu hiển thị đúng vị trí.
- Tháng11: Lê Minh Khang19/11,0.5 công/4 giờ, caHC08–17, đi muộn240phút. Mở Tổng hợp, Đơn từ(1) thấy CT-2026-000013/Công tác Đà Nẵng và link thật, Phạt, Tiến trình tính công. Mở form sửa công, không nhập/lưu; Escape đóng và trả focus về bảng.
- Cuộn ngang giữ cột nhân sự, đọc được cột tổng. Tab Chi tiết hiển thị thông tin tháng và mô tả chỉ tiêu thật.
- Native Safari resize khoảng1810px→950px→600px rồi trả rộng ban đầu: toolbar xuống dòng, bảng cuộn riêng, popup không tràn; tìm kiếm/bộ lọc vẫn dùng được. Chọn Phòng HCNS→ÁP DỤNG, URL department=org-helios-hr và đúng1 người Nguyễn Hải Anh. Trả về URL gốc tháng12/all.
- Chốt tháng12 chỉ mở và HỦY BỎ; không chốt, tính lại, sửa công, thêm người, tạo đơn hay export dữ liệu trong lượt UI này.

## Kiểm tra và giới hạn

13 test API thuộc timesheet/adjustments/export đạt; có ca mới phân biệt trước ngày vào làm/ngày nghỉ, vị trí thật, department scope, sourceRequestId và ngoài scope. Web/API typecheck, lint file đổi, web build webpack và audit feature strict được chạy. GitNexus impact đã chạy trước edit: buildLOW(2caller/5symbols), detailLOW(3caller/5symbols), getTimesheetDataLOW(1process); index UI bị lỗi resolve và trả CRITICAL1089/570caller/109process không phù hợp; đã cảnh báo và kiểm tra text caller thật chỉ ở trang này. Detect changes staged/compare main được soát trước commit.

Mẫu bảng nhiều đối tượng/chu kỳ, công thức tùy biến và các cột phạt/loại nghỉ tùy mẫu vẫn thuộc AT-26/AT-27 todo. Tab chi tiết Helios hiển thị chỉ tiêu có sẵn, chưa có trình sửa công thức như Trial. Chốt đơn/Import/Thêm người chưa có nghiệp vụ tương ứng nên nút tắt với giải thích; danh sách nhân sự Helios tự xác định từ hồ sơ theo thời gian làm việc. Tab Đơn từ chỉ gồm điều chỉnh đã được ghi vào ngày công, chưa phải mọi đơn chờ duyệt. Không hiển thị tiến độ100%, công ăn hoặc tiền phạt giả.

Môi trường root dev từng giữ Prisma Client cũ làm watcher lỗi work_regime; đã generate lại bằng schema root và khởi động lại watcher API4000, biên dịch0lỗi. Không áp migration, đổi credential hay thay dữ liệu DB. Bản sửa hiện chỉ ở local; không kết luận toàn bộ engine tương đương Trial.

API typecheck cuối: root dùng client sinh từ schema root đạt; worktree lv-ui dùng Prisma Client riêng sinh trong `.logs/at16-prisma/client` và tsconfig tạm đạt (hai nhánh có schema tài khoản khác nhau). Không thay client dùng chung của root khi kiểm tra nhánh này. Web build cuối đạt sau chỉnh mobile/filter; lint và feature audit strict ở cả worktree/root đạt.

GitNexus detect cuối: staged16file/25symbol, đúng phạm vi attendance và docs. Công cụ vẫn báo CRITICAL với hơn1000flow do lỗi resolve (detail bị gắn vào nhiều hàm trùng tên); đã soát diff thực tế, không thay guard/session/worker/payroll. Compare main585file là chênh nền nhánh từ trước, không phải phạm vi commit này.
