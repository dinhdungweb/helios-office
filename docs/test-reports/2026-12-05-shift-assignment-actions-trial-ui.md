# AT-07 / AT-31 — Sửa điểm vào và form phân ca theo Trial, 05/12/2026

## Phát hiện sửa sai

Bản9fe7e78 mới căn bảng, còn tự đặt menu Phân ca và Xem theo tuần/tháng. Người dùng chỉ ra khác mẫu. Safari Trial đã mở lại trực tiếp:

- `https://trial.1office.vn/apps/timekeep-attendance-month?month=12&year=2026&view_id=1`: thanh action Xem theo / Thời gian / Export / Cài đặt. Xem theo mở danh sách bảng công (toàn công ty hoặc các bảng đã cấu hình), không phải tuần/tháng. Nhấn chính icon mở được menu; nhấn một số phần text không mở.
- Dấu + đầu trang mở menu tạo: Bảng chấm công, Tự động chấm công, Phân ca, Máy chấm công, Quản lý ngày nghỉ, Bảng tổng hợp nghỉ bù. Chọn Phân ca → `/apps/timekeep-attendance-assign/add`, trang Tạo mới phân ca riêng.
- Thông tin chung: Tiêu đề*, Kiểu phân ca* (phòng ban/vị trí, cá nhân, lưu động), Loại ca* (Hành chính/Ca kíp), Phân công* (Lặp theo tuần, Theo ngày cố định, Lặp theo chu kỳ ngày, Theo khoảng ngày), ngày áp dụng.
- Thông tin phân công: nhóm phòng ban/vị trí/chức vụ và điều kiện; hoặc bảng nhân sự với mã/vị trí/phòng ban và ca từng cột. Tuần có Thứ2–6, Thứ7 lẻ/chẵn, Chủ nhật. Ngày cố định có ngày/ca theo từng nhân sự; chu kỳ mặc định3 ngày; khoảng ngày có cột theo ngày. Lưu động có thêm nơi hỗ trợ/vị trí/tự động chấm công.
- Cuối form có đính kèm máy/cloud và footer CẬP NHẬT/HỦY BỎ. Chỉ mở/chuyển các lựa chọn rồi HỦY BỎ, không tạo hoặc sửa dữ liệu Trial/SRG. Chrome Trial là phiên khác, đường bảng phân ca báo không có quyền; không đổi quyền/đăng nhập để vượt qua.

## Bản sửa localhost

Trang bảng `/user/attendance/shift-schedule`: bỏ menu ghi trên toolbar và bước chọn ô; popup ô chỉ xem. Dấu + dùng menu chung → Phân ca → `/user/attendance/shift-schedule/new`. Người không có quyền manage không được hiện điểm tạo; API dùng guard manage và data scope như cũ. Thời gian dùng picker tháng chung, không hiện input tháng và mũi tên tuần trên toolbar. Xem theo hiện các phạm vi công ty/phòng ban có dữ liệu được phép đọc.

Form riêng dùng component chung, cột nội dung550px, ô48px, hai section, bảng cá nhân cuộn ngang và footer cố định. Đã nối các kiểu phòng ban/vị trí và cá nhân; bốn cách xếp có thể lưu nhiều ca khác nhau trong một yêu cầu. Ô không chọn giữ lịch cũ; ngày ngoài thời gian làm việc bị bỏ khi lập lịch và bị API từ chối nếu gửi trực tiếp. Tiêu đề cùng nhãn loại ca lưu trong ghi chú ô; audit lưu yêu cầu. Lặp được triển khai thành lịch cụ thể trong khoảng ngày, không tạo cấu hình phân ca dài hạn.

API mới `POST /shift-assignments/calendar`: DTO kiểm tra từng ô; từ chối trùng người/ngày, ngoài scope, ca lưu trữ, ngoài thời gian làm việc, kỳ chốt và hạn sửa/tạo ca. Kiểm tra toàn bộ trước một transaction, tối đa5000ô/366ngày; audit và gọi tính lại sau lưu. Các assign/clear/bulk/mySchedule/resolver/guards cũ không sửa. Không migration hoặc đổi DB schema.

## Safari localhost đã thực hiện

1. HỦY BỎ → bảng, dấu + → Phân ca mở trang tạo riêng bằng menu.
2. Chọn Phân ca cá nhân / Theo ngày cố định. Nhập QA AT31 Safari 0512, chọn đúng QA_CALC_1796197257345 qua mã (có hồ sơ trùng tên), lịch chung chọn13/12/2026, chọnCA2, bấm CẬP NHẬT.
3. Đọc lại bảng: đúng QA này13/12 thànhCA2, hồ sơ trùng tên còn lại vẫnN. Bấm ô thấy13:00–22:00, Xếp riêng, ghi chú `QA AT31 Safari 0512 · Hành chính`. Giữ1ô QA này để người dùng xem, không sửa nhân sự thật. Đây là dữ liệu local, không phải QA-E2E production/mã23.
4. Thử Xem theo và Thời gian: menu phạm vi; lịch12tháng mở/đóng. Form nhóm chọn Phòng HCNS, chuyển chu kỳ3ngày thấy3hàng; chỉ xem, HỦY BỎ không lưu nhóm.
5. Thu cửa sổ từ1810px xuống khoảng600px, cuộn đến cuối form: ô nhập xuống một cột, bảng/selector không tràn, footer trên bottom nav và hàng cuối vẫn đọc/thao tác được; trả lại cửa sổ rộng và bảng mặc định.

Lỗi trong quá trình thử đã xử lý: CSS menu floating chưa có trong form mới nên bị khung bảng cắt; đã thêm style cục bộ và thử lại cả menu nhân sự/ca/lịch. Dev web cũ nạp module không đồng bộ nên chuyển riêng web3000 sang webpack. Bài test planner ban đầu import source web từ API khiến tsc đổi thư mục output; đã chuyển test về web, xóa riêng tsbuildinfo tái tạo được và khởi động lại API4000. API đã khởi động thành công và form đã lưu thật sau đó. Không lưu thành công ở lượt báo Cannot POST. Giữ các session dev web19595/API79795; không clone thêm source/VPS.

## Kiểm tra

24testAPI trong4suite đạt;3test planner web qua node:test đạt (tuần, thứ7 luân phiên, fixed/cycle/range, xung đột, ngày làm việc). Web build webpack/typecheck; API typecheck bằng client riêng của schema worktree và root API đạt. Lint không lỗi;4warning hook cũ trong UserQuickCreateMenu không thuộc dòng sửa. Feature audit strict và GitNexus detect staged/compare main soát trước commit.

Impact trước sửa: Board1caller/1flow LOW; page/const menu UNKNOWN nên kiểm tra text. Class service5caller, controller2caller,183flow CRITICAL: đã cảnh báo; chỉ thêm phương thức mới vào class, giữ các phương thức ghi cũ. Form mới chưa có trong index khi impact (not found); có báo cáo phạm vi riêng sau index/detect.

## Phần chưa tương đương

AT-31 giữ partial. Chưa có phân ca lưu động/hỗ trợ phòng ban, chức vụ/điều kiện OR nâng cao, nhiều ca cùng ngày, upload đính kèm, cấu hình lặp không ngày kết thúc hoặc tự áp nhân sự mới theo rule. Loại ca hiện là metadata ghi chú, không phải engine phân ca riêng. Form yêu cầu ngày kết thúc với lịch lặp/khoảng; chỉ lập lịch tối đa366ngày. Thứ7 lẻ/chẵn hiện theo thứ tự xuất hiện trong tháng, đã ghi ngay trên UI; chưa xác minh quy ước tính của Trial bằng dữ liệu đã lưu. Không kết luận engine giống100%.

Xem theo hiện là phạm vi công ty/phòng ban, chưa phải mẫu bảng công tùy biến AT-26; không tạo danh sách mẫu giả. Các cột phép/bù/công chuẩn của bảng Trial và exportExcel tùy mẫu vẫn như giới hạn báo cáo trước. Chưa nghiệm thu tảiCSV sau lần Safari yêu cầu quyền tải. Trong ca này chỉ lưu qua Safari kiểu cá nhân/ngày cố định; các chế độ khác có test planner/API và mở form, chưa nghiệm thu ghi từng chế độ qua UI.

GitNexus detect sau index: staged18file/7symbol/1011flow CRITICAL, comparemain603file/465symbol/1016flow CRITICAL. Index bỏ sót symbol UI và gộp const `user` trong test mới vào rất nhiều flow cũ; không coi số này là bằng chứng thay đổi auth/payroll. Đã cảnh báo và kiểm tra diff/call sites thủ công:14file code phân ca/menu/action/test và4file docs, không có env/schema/payroll/guard/method ghi cũ. So main còn bao gồm baseline nhánh trước. Feature audit strict cả hai source đạt; health local DB/Redis/worker up. Chưa push/deploy.
