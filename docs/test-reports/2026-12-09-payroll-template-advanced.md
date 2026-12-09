# PY-06 — Đối chiếu cấu hình nâng cao mẫu lương, 09/12/2026

## Mẫu trực tiếp đã xem

Safari, vai trò Admin, chỉ đọc trên Trial:

- `/apps/wage-template/add`: bộ chọn quyền xem có Nhân sự / Phòng ban / Vị trí / Chức vụ / Quyền; phạm vi Tất cả / Công ty / Chi nhánh / Phòng ban. Lịch tự tạo gồm Không tạo, ngày cuối tháng, ngày 1–31 cho tháng trước hoặc hiện tại. Có liên kết tổng hợp và hiển thị phiếu. Cột có hiển thị trong tổng hợp và tổng/min/max/trung bình. Không lưu form mẫu.
- `/apps/wage-wage/view?ID=1907&name=visual-detail&tab=detail`: ví dụ bảo hiểm dùng cột lương đóng bảo hiểm.
- `/apps/wage-wage/view?ID=1905&name=visual-detail&tab=detail`: ví dụ công ty TH có các cột công, lương, bảo hiểm, người phụ thuộc, thu nhập chịu thuế/tính thuế và `SA_PIT(ASSESSABLE_INCOME)`; các khoản khấu trừ nhập theo cột. Một công thức BHXH trong mẫu đang thiếu toán hạng; không chép lỗi đó hoặc lấy các tỷ lệ, trần, giảm trừ trong dữ liệu Trial làm mặc định pháp luật.
- `/apps/wage-report_tax`: danh sách thuế trống, tùy chỉnh năm/quý/tháng, công ty, từ khóa. `/settings/wage-settings-general`: chưa thấy trang tỷ lệ BHXH/PIT riêng trong phân hệ này.

Không tạo, sửa hoặc xóa dữ liệu Trial. Tab nghiên cứu tự mở đã đóng; không gửi các form có sẵn của người dùng.

## Thực hiện

- Các lựa chọn mới được ghim cùng phiên bản mẫu; kỳ mới sao chép quy tắc xem, liên kết báo cáo và hình thức lương. Sửa kỳ bằng client cũ giữ metadata; sửa mẫu bằng client cũ giữ cấu hình nâng cao chưa gửi.
- Scheduler tạo kỳ nháp theo ngày Việt Nam, xử lý ngày cuối tháng, ngày 29–31 và chuyển năm. Kiểm tra lại tài khoản/quyền người lưu phiên bản, sử dụng đường tạo kỳ thông thường và nguồn công đã chốt; khóa duy nhất chống trùng. Lỗi nguồn/phạm vi được thử lại, không tính hoặc công bố lương tự động.
- Quy tắc xem giao với quyền đọc lương hiện có của tài khoản; không cấp quyền phân hệ mới. Lọc danh sách, số người, số tiền, dòng chi tiết và quyền tải tài liệu chung. Quản lý vẫn bị giới hạn theo phạm vi quản lý vốn có. Phiếu cá nhân giữ luồng riêng.
- Tổng/min/max/trung bình tính trên các dòng gốc; trung bình cấp cha không lấy trung bình của các trung bình. Tách tiền tệ. Ẩn cột tổng hợp không xóa cột trong bảng nhân sự/phiếu. Các cột định danh được hiển thị đúng là ẩn ở tổng hợp.
- Mẫu ngừng liên kết không được chọn làm nguồn báo cáo mới; báo cáo lịch sử giữ nguồn cũ.

## Safari QA đã chạy

Môi trường riêng: web `3100`, API `4100`, DB `helios_payroll_qa_20261208`, Redis DB 5; không ghi dữ liệu lương production hoặc DB gốc.

1. Admin tạo `BL_0002`, tên **QA Cấu hình nâng cao 0912**, từ khóa `QA_ADV_0912`, nguồn thủ công, Khang xem theo phòng ban, ngày 9 tạo tháng trước, không liên kết tổng hợp, cột `THUC_LINH = 1000`, hiển thị tổng hợp theo trung bình. Lưu và đọc lại đúng toàn bộ lựa chọn.
2. Khởi động lại riêng worker QA để kiểm tra lượt quét lúc khởi động: kỳ tháng 11/2026 `7f98ba50-c82a-489b-9eb0-7f907c1dae92` tự xuất hiện, nháp 0 nhân sự. Không dùng API để tạo kỳ thay thao tác UI.
3. Admin tạo thêm kỳ tháng 10/2026 `e2331d97-355c-4ca5-8d83-127e748e876a` từ mẫu bản 1, chọn nguồn công đã chốt và phòng QA. Qua menu Tính lại → Đồng ý: 2/2, mỗi người 1.000; tab Tổng hợp phòng ban có 2 người và trung bình 1.000.
4. Admin sửa mẫu thành bản 2: tắt lịch, đổi người được xem sang QA Lương A. Đọc lại đúng bản 2; kỳ cũ vẫn ghim bản 1.
5. Admin tạo kỳ thủ công tháng 12/2026 `27f61db1-1268-497d-9662-3dc5b408a25d` theo bản 2, thêm QA Lương A qua giao diện.
6. Đăng xuất Admin, đăng nhập `khanglm` qua form: hiện đúng Lê Minh Khang. Danh sách có kỳ tháng 10 theo bản 1, không có tháng 12 theo bản 2. Mở tháng 10 đọc đúng 2 dòng, không có nút sửa/tính/tạo; dán đường dẫn tháng 12 chỉ hiện danh sách được phép, không mở chi tiết bị hạn chế.

## Phần cần theo dõi

- Lịch Không tạo/ngày 9 tháng trước đã lưu và chạy thật; ngày cuối tháng, ngày 29–31, năm mới và nguồn chưa hợp lệ được kiểm bằng test, chưa chờ thời gian thật của các ngày đó.
- Trial chỉ có nhãn cho lựa chọn ngày cuối tháng, không ghi rõ tháng đích; Helios dùng tháng hiện tại. Chưa kiểm chứng quyền xem có tự cấp quyền phân hệ cho người chưa có quyền đọc ở Trial; Helios hiện chỉ giới hạn quyền hiện có.
- Quy tắc xem kế thừa khi tạo kỳ; giao diện sửa quy tắc riêng tại kỳ và thay công thức cột ngay trong kỳ còn mở. Không đánh dấu PY-06 hoàn thành toàn bộ.
- PY-11/12/13/14 chưa được triển khai trong lượt PY-06 này. Việc xem các công thức bảo hiểm/thuế trên Trial là nghiên cứu, không phải nghiệm thu các chức năng đó.
- Đăng xuất trên cổng QA 3100 gặp `Invalid redirect uri` của Keycloak dùng chung; cookie app đã thoát, quay lại `/login` đăng nhập được. Không thay cấu hình Keycloak để tránh ảnh hưởng môi trường gốc.

## Kiểm tra tự động và trạng thái phát hành

- 935 test đơn vị / 116 suite, 90 e2e / 15 suite, 15 UI policy đạt; API và web webpack production build, TypeScript đạt; lint 0 lỗi / 81 cảnh báo cũ; audit features strict đạt.
- Bổ sung hồi quy lịch chờ nguồn công: sửa tên/cột nhưng giữ lịch không làm mất kỳ đang chờ; lịch mới bật/thay đổi không tự tạo lùi trước ngày bật. Người lưu phiên bản mới nhất vẫn phải còn quyền tại thời điểm chạy.
- GitNexus staged: 42 tệp / 218 ký hiệu / 42 luồng, CRITICAL; đã cảnh báo và soát thay đổi theo luồng quyền, tổng hợp và scheduler. `main` local rất cũ nên compare báo cả lịch sử; origin/main mới có sửa AT-31 riêng, chưa gộp vào nhánh này.
- Safari đã quan sát lại chi tiết kỳ: tên Khang/phạm vi phòng ban đúng bản 1, liên kết tổng hợp Không; cột định danh Ẩn trong tổng hợp/Hiện trên phiếu. Bộ chọn hết trùng, đủ tab Nhân sự/Phòng ban/Vị trí/Chức vụ/Quyền.
- Safari cửa sổ 574px, zoom 115%: thông tin và quy tắc xem xếp một cột, chip tên dài xuống dòng, nút cuối form nhìn thấy. Sửa cuộn ngang toàn trang để bảng tự cuộn đến cột cuối; menu tổng hợp không bị cắt. Bộ chọn người xem dùng vị trí cố định theo viewport, focus không kéo trang, một vùng cuộn lựa chọn. Escape đóng/trả focus; HỦY BỎ về danh sách, không lưu thử. Đã khôi phục zoom 100% và kích thước cửa sổ.
- Bản gộp main AT-31 đã đạt 21 UI policy, web webpack production build, TypeScript và lint 0 lỗi/81 cảnh báo, audit strict. API không thay đổi so với lượt 935 unit/90 e2e đã đạt. GitNexus compare origin/main: 43 tệp/216 ký hiệu/42 luồng, CRITICAL đã cảnh báo và soát đúng phạm vi.
- Source root đã nhận patch phần lương chọn lọc; WorkerModule giữ provider sẵn có và thêm scheduler lương, không đưa AccountActivationScheduler từ nhánh khác vào root. Root API/web TypeScript đạt, giữ `.env` và thay đổi khác. Chuẩn bị push main và theo dõi auto-deploy; chưa xác nhận production ở mốc này.

## Hậu triển khai 09/12/2026

Main `f8b0d21d39514e4f74aa6ef4c2300272f2999fff` được VPS160 nhận lúc 11:15, DEPLOY_OK lúc **11:27:33 +07**. Đọc marker trong API/web/worker đều cùng SHA. Health lúc 11:27:37: database/Redis/worker up, heartbeat mới. Pipeline VPS đạt 935 unit, 90 e2e, 21 UIpolicy, audit strict, API/web webpack build, types, lint 0 lỗi/81 cảnh báo cũ. Không migration mới.

Safari production Admin: tải lại sau chuyển bản, Tạo nhanh → Loại bảng lương; menu người xem có đủ 5 tab, tải nhân sự/phòng ban thật, một vùng cuộn; phạm vi đủ 4 lựa chọn. Lịch có Không tạo/ngày cuối tháng/ngày 1–31, cấu hình liên kết/phiếu/tổng hợp có mặt. Bảng cuộn riêng, nút footer nhìn thấy. Escape và HỦY BỎ về danh sách vẫn 0 mẫu. Không lưu mẫu, tính hoặc công bố lương thật; nghiệm thu nghiệp vụ ghi đã thực hiện ở QA riêng. Gián đoạn 502 ngắn trong lúc tái tạo container đã hết.

Source root nhận patch lương chọn lọc, root API/web types/audit strict đạt; giữ env và thay đổi khác. QA web3100/API4100 đang chạy, worker QA Redis5 dừng; root4000 health DB/Redis/worker up. PY-06 vẫn partial theo các mục còn mở, PY-11–14 chưa triển khai. Ghi nhận hậu deploy chỉ lưu local, không tạo push docs-only kích thêm một lượt build.
