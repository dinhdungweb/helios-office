# AT-16 / AT-18 — Hiển thị nghỉ, ngày lễ và quỹ phép

Ngày 08/12/2026. Nhánh `fix/AT-16-leave-timesheet`, nền `2cab671` (code VPS hiện tại `bfd197c`).

## Đối chiếu Trial trực tiếp (Admin, chỉ xem)

- `/apps/timekeep`: bảng HCM 1Office view41, đã xem tháng12/10/09. Ngày01–02/09 ô có nền đỏ, số công0 kèm L nhỏ phía trên, tooltip Nghỉ lễ. Công chính có Công ca/Công lễ/Công công tác; các chỉ tiêu tổng của mẫu là công thức tùy biến.
- Tháng12, Nguyễn Sơn Hải01/12 hiện0,6 và V; popup Tổng hợp có0,6công/5giờ; tab Đơn từ hiển thị hai Đơn vắng mặt, lý do Nghỉ hội họp,học tập (không tính công), giờ23–01 và04:30–05:30, liên kết riêng từng đơn. Không có ký hiệu VM cố định thay số công.
- Nhóm Nghỉ tách từng lý do, quan sát được CL1/Nghỉ có lương (1), P/Nghỉ phép năm, PN/Nghỉ phép, SIL/Nghỉ không lương, Ô/Nghỉ ốm, TS/Nghỉ thai sản…; quỹ Nghỉ phép có Đầu kỳ/Đã dùng/Cuối kỳ.
- Đã mở Chi tiết bảng chấm công và cấu hình view41 để đọc công thức, không sửa/lưu/chốt/tính lại Trial. Chưa gặp ô ngày có đơn nghỉ có lương trong các dòng Trial đã xem; cách số công kèm mã nhỏ ở ô nghỉ triển khai theo cấu trúc marker quan sát ở lễ, không tuyên bố đã đối chứng pixel ô nghỉ có lương Trial. Những lần mở thêm cài đặt bị công cụ dừng do Safari thay đổi, không vượt qua chặn.

## Thay đổi

- Bảng quản trị `/user/attendance/timesheet`, không sửa bảng công cá nhân. Thêm nhóm Nghỉ theo danh mục LeaveType thật (giữ loại cũ nếu có đơn trong tháng), quỹ phép tháng Đầu kỳ/Đã dùng/Cuối kỳ. Không chép danh mục mẫu giả vào công ty.
- Mã hiển thị từ mẫu cho bốn loại chuẩn: annual→P, sick→Ô, unpaid→SIL, maternity→TS; mã tùy chỉnh giữ chữ hoa của mã thật, đầy đủ tên ở tooltip và accessibility. Không đổi mã DB/payload. Nghỉ cả ngày không còn gộp hết thành P; số công và marker tách nhau, có phân loại có lương/không lương trong chi tiết.
- Tách `holidayUnits` và `leavePaidUnits` từ kết quả paidLeaveUnits đã lưu và các điều chỉnh nghỉ đang áp dụng. Cột Công lễ chỉ chứa phần lễ; thêm cột Nghỉ có lương. Tổng công vẫn bằng workUnits + paidLeaveUnits của engine, không tính lại hoặc cộng nghỉ lần hai.
- Breakdown dựa trên điều chỉnh leave chưa thu hồi và nguồn đơn approved đúng người; loại nháp/chờ/hủy/nguồn người khác bị bỏ qua. Danh mục nghỉ cũ vẫn giữ tên/paid snapshot của đơn trong chi tiết. Các truy vấn dữ liệu nghỉ/quỹ chỉ dùng ids nhân sự đã qua scope và phân trang bảng công.
- Quỹ đọc sổ giao dịch theo ngày hiệu lực, chia giao dịch used/refund theo ngày nghỉ của đơn qua các tháng, giữ số dư nhập trước khi có ledger. Pending không trừ quỹ; quỹ cuối kỳ có tooltip đầu kỳ + phát sinh − đã dùng − hết hạn. Đây là quỹ gốc, không cộng hạn mức ứng phép dự kiến.
- Popup Đơn từ bổ sung thời gian bắt đầu/kết thúc (cả ngày cho ca qua đêm), nhãn tính công/không tính công và có lương/không lương. Giữ cách ẩn giờ sửa tay nếu punchesSet=false; cửa sổ đơn được trả trong requestWindow riêng.
- Excel dùng cùng số liệu, loại nghỉ, quỹ tháng, tách lễ/nghỉ có lương ở cả sheet tháng và chi tiết; ngày tương lai/trước vào làm để trống.
- Sửa max-height bảng ở màn hình hẹp để còn ít nhất240CSSpx, tránh hàng tiêu đề chiếm hết khung khi viewport cao thấp (đã phát hiện ở zoom300%≈605CSSpx). Giữ cuộn ngang/cột cố định/focus.
- Không migration, không đổi công thức engine, guard, quyền, log gốc, chính sách phép, nhóm quyền hoặc mật khẩu.

## Safari localhost — API/DB thật

Đăng nhập Admin bằng thông tin đã lưu trong Safari. Mọi thao tác nghiệp vụ chỉ đọc, không tạo/duyệt/hủy đơn mới, không bấm Lưu/Tính toán/Chốt. Có truy vấn DB local chỉ đọc để xác định hồ sơ/ngày đã có dữ liệu; không dùng API/DB thay thao tác ghi UI.

- Tháng12: nhóm Nghỉ/7loại thật, quỹ theo người hiện đúng khác nhau: Hải Anh11→12, Khang10→11, QA_CALC_1796197257345 có2→3. Kết quả công cũ QA04/12 vẫn0,5công/4giờ.
- Tháng11, Khang26/11: trực tiếp thấy0 kèm P nhỏ phía trên. Tooltip/AX có tên Nghỉ phép năm,1ngày có lương, công nghỉ có lương1. Popup Tổng hợp0công làm+1công nghỉ có lương; Đơn từ có NP-2026-000015 (có lương)/Đang áp dụng/link đúng; đơn đổi ca thu hồi vẫn đọc được lịch sử, không áp lại.
- Tháng11: cột P của Khang=1, quỹ Đã dùng=1, Cuối kỳ=10; cột nghỉ có lương tách khỏi Công lễ. Tháng12 quỹ Khang=10→11, đã dùng0, không lấy used lũy kế cả năm làm số tháng.
- Khang24/11:0,25công/2giờ; tab Đơn từ VM-2026-000003 vắng mặt việc công ty (tính công),14:00–16:00 ngày24/11; LT đã thu hồi vẫn hiển thị thu hồi. Khang23/11: VM-2026-000009 việc riêng (không tính công),09:00–10:00, link đúng.
- Cuộn ngang bằng chuột thấy đầy đủ nhóm Nghỉ/quỹ/Công chính, desktop và zoom300%≈605CSSpx. Sau sửa chiều cao, các dòng nhân sự còn hiển thị và cuộn được; trả zoom100%. Để tab local ở tháng11/phần tổng hợp để xem lại.
- DB local chưa có AttendanceDay holiday. Đã xem Safari local02/09: nền lễ, dấu –ᴸ nằm cạnh nhau; chưa có kết quả tính nên giữ dấu – thay vì giả0 hoặc ghi nhầmN/nghỉ tuần. Ngày lễ đã có kết quả dùng số công kèmL, giữ marker cả khi lịch lễ hiện tại bị gỡ nhưng kết quả còn trạng thái holiday. Không tạo thêm lễ hoặc tính lại tháng cũ trên người thật chỉ để lấy ảnh. Nhánh phân tách lễ đã được kiểm tra bằng test số liệu/export; mẫu màu/marker đã xem trực tiếp ở Trial. Chưa nghiệm thu tải tệp Excel qua Safari ở lượt này; kiểm tra nội dung handler bằng test.
- Server Next dev local cũ bị treo ở compile login, đã khởi động lại bằng Node22/webpack, bind127.0.0.1, phiên36532; log root `.logs/at16-leave-web-dev.log`. API4000 đã nhận patch bằng watcher; không sửa môi trường/credential.

## Kiểm tra kỹ thuật / bàn giao

- 75test/6suite hồi quy đạt: attendance timesheet, breakdown/ledger, export, sửa công, engine và leave report; xem `.logs/at16-leave-final-regression.log`.
- API worktree dùng Prisma Client riêng `.logs/at16-prisma/client` với tsconfig tạm (schema nhánh tài khoản khác root). Typecheck thường ban đầu phát hiện client dùng chung không đúng schema; không sửa/bỏ tsconfig để che lỗi. Root API typecheck với schema root đã đạt. Web build webpack/TypeScript, lint và feature audit strict theo log cuối.
- GitNexus trước sửa: build2caller, TimesheetBoard1caller/1flow, cellContent1caller/2flow, popup1caller/2flow; detail3caller, export.sheets1caller. LOW, đã báo phạm vi. Index chậm6commit và FTS disabled: đã thử query, dùng impact có định danh và xem caller trực tiếp. Helper mới chưa có trong index; caller duy nhất build, chỉ đọc dữ liệu scoped, được kiểm tra riêng.
- Detect cuối trước commit:17tệp/60symbol/7process, HIGH; đã cảnh báo người dùng và soát diff đúng attendance/UI/Excel/tests/docs. Các alias tên build trùng nhiều module làm trace process rộng; đã kiểm caller thật, payroll vẫn đọc AttendanceDay trực tiếp và không đổi. Compare main720tệp/CRITICAL/truncated là lịch sử toàn nhánh, không phải riêng bản sửa. Helper mới chưa nằm trong index được review trực tiếp, không bỏ qua cảnh báo. Logs `.logs/at16-leave-detect-staged.json` và compare.
- Chưa push/deploy bản này. VPS vẫn codebfd197c, không có thay đổi dữ liệu production trong lượt sửa. AT-26/27 mẫu/công thức tùy biến vẫn ngoài phạm vi; bảng này chỉ bổ sung các đại lượng nghỉ theo engine/sổ phép hiện có.

## Phát hành trên nền main b026eb3

- Ngày 08/12: áp riêng commit a292215 lên nền main, giữ các sửa CORE-29/30/31. Xung đột chỉ ở handoff, đã giữ cả hai lịch sử.
- Kiểm tra tích hợp: 65 test/6 suite hồi quy đạt; typecheck web/API, build web webpack và audit strict đạt. Lint 0 lỗi/81 cảnh báo có sẵn.
- GitNexus impact các điểm vào LOW (1–3 caller trực tiếp); detect staged 17 tệp/20 symbol/6 flow HIGH do các method build trùng tên. Đã soát diff và các caller thật; không schema/migration/engine mutation.
- Push main để pipeline VPS kiểm thử đầy đủ trước chuyển release. Chưa ghi nhận deploy thành công ở thời điểm commit.

## Xác nhận production08/12/2026

- Main `fdb9c11fbabce433869fe2fcda98da80467cb121`, VPS160 DEPLOY_OK17:47:36+07; service kết thúc17:47:40. Pipeline đầy đủ đạt trước đổi release.
- Safari Admin production đã reload bảng công:7loại nghỉ, quỹ đầu/đã dùng/cuối, Công lễ và Nghỉ có lương riêng; Trần Thị Mai Ngọc03/12 nghỉ có lương1,07/12 nghỉ không lương1, tổng công hưởng lương1. Chỉ đọc, không sửa/tính/chốt dữ liệu production.
