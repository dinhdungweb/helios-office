# PY-03/04/06/20 — Sửa giao diện lương theo Trial trực tiếp, 09/12/2026

## Phạm vi đối chiếu

Safari Admin, chỉ đọc Trial: `/apps/wage-template/add`, `/apps/wage-template/view?ID=217`, hộp Bảng lương tại mẫu 217; danh sách `/apps/wage-wage`, kỳ 1905 ở Bảng lương/Chi tiết công thức/Tổng hợp lương/Dashboard/Đính kèm. Không gửi form hoặc tạo/sửa/xóa dữ liệu Trial.

Các khác biệt đã sửa:

- Hộp tạo kỳ Trial chỉ chọn tháng. Helios bỏ khối nguồn/phạm vi thừa; gửi templateId/version/month, kế thừa nguồn, phòng ban, vị trí và quyền xem ở backend hiện có. Không đổi API/DTO/DB/guard/audit.
- Form mẫu: nhóm thu gọn, kiểu ô 48px, nhãn nổi và dấu bắt buộc, ký tự cột trong ô khóa, dấu cộng tròn; bỏ đoạn giải thích từ khóa/hàm và nút Tính thử công thức khỏi form sử dụng. Trang tính thử chuyên biệt giữ đường dẫn cũ nhưng không chen shortcut vào danh sách.
- Chi tiết mẫu: thứ tự trường theo Trial, bỏ thông tin phiên bản/trạng thái thừa trong khối thông tin chính, hiển thị Lịch sử hoạt động từ các lần lưu có thật và liên kết xem phiên bản. Không giả tên tác giả audit.
- Chi tiết kỳ: bỏ dòng Đã tính toán thường trực khi hoàn tất, giữ tiến độ lúc chạy/lỗi; năm tab và toolbar như Trial, quy trình duyệt chuyển vào menu nhưng vẫn giữ khả năng đọc theo quyền cũ. Bỏ thông tin liên kết tổng hợp khỏi Chi tiết công thức để thứ tự trường khớp; ghim phiên bản vẫn giữ và xem qua liên kết.
- Tổng hợp: căn số, khoảng đệm và hướng dẫn cập nhật công đúng vị trí; Dashboard chỉnh typography/ô chỉ số, thu gọn nhóm, trạng thái không dữ liệu trung tính. Không giả số liệu cơ cấu lương khi chưa có cấu hình.
- Đính kèm: bỏ form file native thường trực; giữ input/hook tải lên từ menu, quyền toàn kỳ/2FA không đổi. Trạng thái trống và thu gọn theo Trial.
- Tên nhân sự được chọn hiển thị gọn, mã vẫn trong danh sách tìm kiếm; bộ chọn không còn kéo trang và chỉ một thanh cuộn.

## Safari QA

Môi trường cô lập QA3100/API4100, DB `helios_payroll_qa_20261208`, Redis5, worker QA đang dừng. Không ghi lương production.

1. Mở BL_0002 phiên bản 2, tạo kỳ bằng duy nhất tháng 01/2027 qua UI. Kỳ `e19934cb-999f-4118-ae82-8560979cd0f2` xuất hiện trong danh sách (10→11). Mở Chi tiết công thức: ghim bản 2, QA_ADV_0912, nguồn thủ công, QA Lương A xem theo phòng ban, cột THUC_LINH=1000; không nhập lại các trường đó.
2. Kỳ tháng 10 `e2331d97-355c-4ca5-8d83-127e748e876a`: vẫn giữ 2 nhân sự/tổng 2000 và tổng hợp trung bình 1000. Các tab, toolbar và menu Thêm tài liệu → Tải lên trực tiếp mở được; không tải tệp hoặc chạy lương lần nữa.
3. Đính kèm không còn form native; nhóm trống, tổng hợp, Dashboard đã xem lại, thu gọn/mở lại nhóm đạt. Menu Quy trình duyệt còn liên kết, không thêm quyền truy cập mới.
4. Form sửa mẫu ở 574px, zoom115%: trường một cột, chip QA Lương A gọn, popup đủ5tab/một thanh cuộn/không tràn; cuối form nút phía trên bottom nav. Thu gọn/mở lại cột đạt. HỦY BỎ, không lưu thay đổi mẫu; khôi phục zoom100%/cửa sổ đầy.

## Giới hạn

- Màu nhấn QA đang đỏ do lựa chọn cá nhân trong profile-menu; CSS dùng token hiện có, không đổi tùy chọn của người dùng. Production đang dùng cam. Không chép màu cứng vào từng form.
- Trial có tab DATA_PC/DATA_PT theo dữ liệu riêng của mẫu 217; không thêm tab giả vào Helios khi chưa có dữ liệu tương ứng.
- Chọn nhiều bảng công có tên, Cơ cấu lương/Dashboard tùy chỉnh, Biểu mẫu/Cấu hình cột/Nhân bản và các mục nghiệp vụ chưa có vẫn theo backlog; không gọi toàn bộ phân hệ đã khớp hoàn toàn.
- Không đổi cơ chế cấp quyền, tính BHXH/PIT hoặc lương thật trong lượt sửa giao diện này.

## Kiểm tra và phát hành

Webpack production build, TypeScript, lint0lỗi/81warning cũ, audit strict, 21UIpolicy và4test kế thừa kỳ có sẵn đều đạt. GitNexus detect trướccommit:21tệp28symbol26flow, CRITICAL đã cảnh báo/soát đúng phạm vi UI+docs; không API/DB. GitNexus impact đã chạy trước sửa. ViewerRules HIGH1caller3flow và FormulaColumns HIGH2caller3flow đã cảnh báo, chỉ đổi trình bày; các component còn lại LOW. Chưa push/deploy bản UI ở mốc ghi này.

## Hậu kiểm UI 20a1ed9 và bản vá mã kỳ cũ

12:07–12:09 Safari Office Admin đã thấy bản UI mới: shortcut dư biến mất, form nhóm thu gọn/48px/nút cộng tròn, không còn hướng dẫn kỹ thuật và Tính thử công thức; HỦY về0mẫu. Phiên hết hạn được đăng nhập lại bằng gợi ý Admin lưu sẵn của Safari; không đổi credential. Chrome đang được user dùng nên không đọc journal/revisionVPS, hậu kiểm thực hiện bằng Safari và public health.

Mở kỳ hiện có `pay-2026-06` phát hiện lỗi cũ `Validation failed (uuid is expected)` ở Đính kèm. Các API thêm sau dùng ParseUUIDPipe trong khi bản ghi ban đầu dùng mã tháng. Sửa bằng PayrollCycleIdPipe: kế thừa kiểm UUID hiện có, chỉ nhận thêm dạng legacy tháng hợp lệ pay-YYYY-MM, không nhận non-UUID tùy ý. Áp cho tham số cycleId ở6controller liên quan (25handler); entryId/product/template/payslip ID khác giữ pipe cũ. Không sửa recordID/DB/DTO, không nới guard, scope,2FA hoặc bộ lọc phiếu cá nhân.

10unit pipe và10HTTP hồi quy: UUID/legacy đi đúng service; người thiếu quyền vẫn403, viewer không vào cấu hình quản lý, lỗi scope vẫn403; mã sai400 trước service. HTTP dùng PermissionGuard thật và service giả, không giao dịch thật. Toàn bộ945unit/117suite,100e2e/16suite,21UIpolicy/APIbuild/types đạt. Lint chưa có lỗi, đã gỡ import test không dùng (không thêm cảnh báo). GitNexus impact25handlerUNKNOWN vì biên HTTP không có caller trong index; đã rà route/guard thủ công và testHTTP.

QA4100 đã restart riêng bằng API_PORT4100, giữ DBQA/Redis5/worker dừng. SafariQA3100 mở chính kỳ pay-2026-06: Đính kèm ra trạng thái trống, Chi tiết công thức ra thông tin chung, menu Lịch sử hoạt động ra không có kết quả; không còn UUIDerror, không ghi nghiệp vụ. Chuẩn bị push bản vá sau audit/detect; chưa xác nhận bản vá API lên production ở mốc này.

Chốt local legacy: full lint0lỗi81warning cũ, root APItypes đạt sau đồng bộ API riêng và giữ env/dirty khác. Detect staged13file33symbol19flowCRITICAL đã cảnh báo/soát. Code sẵn phát hành; UI20a1ed9 đã phục vụ, bản APIlegacy còn chờ deploy.
