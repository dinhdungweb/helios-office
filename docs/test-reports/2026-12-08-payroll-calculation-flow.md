# PY-06/08/10/15 — Tính từ công, duyệt và xem phiếu lương

Ngày 08/12/2026. Nền phát hành `fdb9c11`; thực hiện riêng tại worktree `helios-office-core29`, không gộp working tree cũ. Mục tiêu là hoàn thiện luồng tính trung tâm, không đóng toàn bộ Phase 5.

## Mẫu thực tế

Đã mở Trial Admin trực tiếp, chỉ xem: danh sách bảng lương nhóm tháng, menu Tính lại, hộp xác nhận “Bạn có chắc thực hiện tác vụ này?” với ĐỒNG Ý/HỦY BỎ; chi tiết ba hàng tiêu đề, thông tin nguồn nhân sự và trang sửa mẫu. Không lưu, tính hoặc công bố trên Trial. Dùng component chung Helios cho điểm vào và hộp thoại đã quan sát. Chưa đối chứng mọi cấu hình mẫu, thuế/BHXH hoặc toàn bộ phiếu cá nhân của Trial.

## Thay đổi nghiệp vụ

- Kỳ có nguồn Bảng chấm công đã chốt đọc lại công/OT/nghỉ có lương và hồ sơ lương đúng ngày hiệu lực khi tính và tính lại. Đổi lương trong kỳ tách giai đoạn; công chuẩn lấy chính sách phân ca/công chuẩn cả tháng, không chia nhỏ mẫu số theo ngày đổi lương hoặc ngày vào làm. Kỳ thủ công giữ số liệu đã nhập.
- Tính cả kỳ chạy BullMQ theo từng nhân sự, bao gồm người đang chờ tính. DB lưu tiến độ, lỗi và phiên bản dòng; một kỳ chỉ có một lượt đang chạy. Giữ đầu vào nhập/công thức sửa tay theo giai đoạn; không tự phân bổ khi nguồn đổi làm giai đoạn không còn tương ứng.
- Worker kiểm tra lại trạng thái tài khoản, thu hồi phiên/quyền và phạm vi cả kỳ. Queue chỉ chứa runId; audit không chứa số tiền/token. Kết quả vẫn mã hóa. Lỗi nguồn giữ kết quả cũ và chặn chốt đến khi có lượt tính thành công.
- API trạng thái trả JSON `{run:null}` nếu chưa chạy, có guard/quyền/2FA và private,no-store. Đã phát hiện và sửa qua Safari lỗi Nest trả body rỗng khi trả trực tiếp null.
- Migration chỉ tạo bảng PayrollCalculationRun và chỉ mục. CORE-31 chỉ cho phép UNIQUE INDEX trên bảng vừa tạo trong cùng migration, vẫn chặn bảng cũ; đã cập nhật controller tin cậy trên VPS bằng commit cố định `4945e5d` và kiểm SHA-256 trước khi đưa migration lên main.

## Môi trường và dữ liệu QA

DB riêng `helios_payroll_qa_20261208` là bản sao local; API4100, web127.0.0.1:3100 và worker chỉ đọc queue payroll-calculation. Không thay tài khoản/quyền/dữ liệu ở DB local gốc hoặc production. Fixture hồ sơ, lương, lịch công, mẫu và người duyệt được chuẩn bị bằng script DB **trước** lượt kiểm tra; không tuyên bố đã tạo những fixture này bằng giao diện. Không đổi mật khẩu/credential Keycloak.

- Phòng QA PY-08 Lương, mẫu QA PY-08 — Lương từ công đã chốt; tháng10/2026, công chuẩn26.
- Công thức QA: `BASIC * (WORK + PAID) / STD + OT * 1000`. Đây là công thức thử, không phải quy định trả lương/OT thực tế.
- A: lương26 triệu ngày01–15,52 triệu ngày16–31; giai đoạn đầu10công +1phép +60phút OT →11.060.000; sau11công →22.000.000; tổng **33.060.000**.
- B: lương26 triệu,21công +1phép +60phút OT → **22.060.000**. Tổng kỳ **55.120.000**.
- Kỳ: `41d8c26b-6c91-4ab8-817d-d8bd7216839e`. Đơn duyệt `BL-2026-000054`, id `cb9f55e1-8b9b-4860-9990-3d71f08b56a9`.

## Safari — thao tác thật qua giao diện

1. Đăng nhập Admin, từ mẫu chọn Tạo bảng lương, tháng10/2026, nguồn Bảng chấm công đã chốt và phòng QA. Tạo kỳ có2người, tiến độ0%.
2. Nhập số liệu người A, chọn cột NET làm Thực lĩnh; không nhập lại mức lương/công hệ thống. Tính thử hiển thị hai giai đoạn11.060.000 và22.000.000; lưu →50%.
3. Menu Thao tác khác → Tính lại → ĐỒNG Ý. Worker tạo kết quả người B, hoàn tất2/2, tổng55.120.000. Tính lại lần nữa vẫn đúng, không tạo dòng trùng; đọc DB xác nhận các lượt completed2/2.
4. Mở lại AttendancePeriod bằng script fixture QA rồi bấm Tính lại trên Safari. Hiện2lỗi, tổng55.120.000 cũ giữ nguyên. Bấm Chốt bị từ chối với thông báo phải hoàn tất tính và xử lý hết lỗi. Khóa lại nguồn fixture, Tính lại thành công2/2.
5. Admin bấm Chốt → Đang duyệt, hiển thị đúng quy trình QA và đơn BL-2026-000054.
6. Đăng xuất, đăng nhập khanglm qua form. Mở đơn và bấm Duyệt; trạng thái Đã duyệt, lịch sử Lê Minh Khang duyệt lúc18:11 ngày08/12/2026.
7. Đăng nhập lại Admin, thấy quy trình Đã duyệt, bấm Công bố phiếu lương và xác nhận → Đã công bố.
8. Đăng nhập haianh (vai trò nhân viên gắn B trong DB QA), mở Phiếu lương của tôi. Chỉ có phiếu22.060.000, công21/phép1/chuẩn26/OT60; không thấy số33.060.000 của A. Không thực hiện chi trả tiền.

## Giới hạn còn lại

- Kỳ mới chọn cột Thực lĩnh một lần qua Nhập số liệu trước khi tính cả kỳ; không đoán cột tiền theo tên. Mẫu có cột nhập cần nhập đủ theo từng giai đoạn.
- Từ khóa riêng của doanh nghiệp chưa có nguồn không được tự gán0 hoặc đoán chính sách. Điều chỉnh thưởng/phạt, thuế TNCN, BHXH pháp định, tạm ứng và đối soát tháng thật còn theo backlog PY riêng; PY-08/10/15 giữ partial.
- Duyệt/công bố và kiểm tra số tiền chỉ thực hiện trên dữ liệu QA local. Production chỉ triển khai code và smoke chỉ đọc; không chạy lại/công bố lương thật để thử.
- Kiểm tra kỹ thuật và kết quả phát hành được cập nhật ở cuối báo cáo sau các gate.

## Gate trước phát hành

- Full unit:901test/106suite; HTTP e2e:90test/15suite (gồm3test hồi quy polling JSON/no-store/lỗi scope); UI policy15test. Worker module khởi tạo đủ các queue cũ và payroll-calculation.
- Web webpack build và API build, TypeScript cả hai, lint0lỗi/81cảnh báo có sẵn đạt; audit strict không route thiếu guard hoặc thiếu backlog.25test Python deploy đạt.
- GitNexus impact trước sửa: preview/calculate LOW1–4caller; mutation UI HIGH3caller và WorkerModule CRITICAL184flow đã cảnh báo trước. Detect staged34tệp/52symbol/1085flow CRITICAL; compare main cục bộ748tệp là lịch sử main cũ, compare origin/main36tệp/53symbol/1010flow CRITICAL gồm CORE31. Đã cảnh báo và rà diff/caller thực tế, không bỏ qua cảnh báo.
- Context trong index có cạnh sai: payrollAttendanceValues bị nối tới resendInvite/AuthController.me và auth methods dù các file đó không import/gọi helper; kiểm source xác nhận chỉ prepare của payroll gọi helper, hai helper chỉ được import vào preview service. WorkerModule chỉ thêm module/processor, giữ nguyên scheduler cũ; full unit/API/worker module và luồng Safari thật đạt. Không sửa AuthService hoặc permission engine để né kiểm tra.
- Không đưa .env, fixture/script .logs, dump, generated next-env hoặc cache vào commit. Root working tree cũ giữ riêng, phát hành từ worktree nền main.

## Trạng thái sau push18:23

- Main `29a045ff871813a6d567ced36b23c4fc6f987ea7` đã nhận cả CORE31 và payroll. Detect staged cuối35tệp/54symbol/1085flow CRITICAL, đã cảnh báo và soát như trên. Đang chờ DEPLOY_OK; không dùng trạng thái push làm bằng chứng đã lên web.
- Root local đã nhận27file code chọn lọc, schema và WorkerModule chỉ thêm phần payroll, không reset/stage/commit dirty cũ. API typecheck +24test payroll +feature audit strict0/0 đạt. Đã tạo lại route types Next local, web typecheck đạt; build/typecheck source phát hành đã đạt đầy đủ.
- Đã dừng API4100/worker QA riêng sau nghiệm thu để tránh dùng chung queue payroll-calculation với worker local gốc vừa nhận code mới. Web dev3100 đã dừng trước webpack build. Giữ DB QA/dump riêng để truy xuất bằng chứng, không xóa dữ liệu gốc. Local3000/API4000/worker gốc vẫn chạy, health DB/Redis/worker up.
- Công cụ điều khiển18:24 không tìm thấy cửa sổ Chrome/Safari; đã hỏi người dùng mở lại để kiểm tra journal và web sau deploy. VPS tự build độc lập.

## Production — smoke ngoài trình duyệt sau chuyển release

- Lúc18:36:46+07 ngày08/12, endpoint calculation-run mới đã chuyển404→401 khi chưa đăng nhập; /login200 và /health200, DB/Redis/worker up, heartbeat mới. Kiểm lại cuối phiên vẫn đạt. Source main là29a045ff871813a6d567ced36b23c4fc6f987ea7; đây là bằng chứng API mới đã phục vụ, không thay cho việc đọc journal/SHA container.
- Chưa đọc được DEPLOY_OK/SHA runtime và chưa mở lại giao diện Admin production: CUA liên tục báo cgWindowNotFound cho cả Chrome/Safari. Đã hỏi người dùng mở lại cửa sổ qua câu hỏi bất đồng bộ; không yêu cầu mật khẩu. Không ghi/tính/công bố dữ liệu lương production để kiểm thử.
- Code đã push, luồng đầy đủ đã QA Safari local; bước còn lại là khi cửa sổ khả dụng: journal deploy đúng29a045f, kiểm3container cùngSHA, mở danh sách/chi tiết bảng lương production và hộp Tính lại rồi HỦY, không chạy lương thật. Báo cáo có cập nhật xác nhận sau push đang lưu local, không đẩy commit tài liệu riêng để kích lại toàn bộ build.

## Production — đã xác nhận qua aaPanel và Safari20:14

- aaPanel160: journal ghi **DEPLOY_OK lúc18:35:54+07 ngày08/12/2026**, SHA `29a045ff871813a6d567ced36b23c4fc6f987ea7`. Không nhầm các marker DEPLOY_OK bbbb/cccc do unit test in trong journal. Các lượt timer20:05–20:10 đều UP_TO_DATE đúng SHA.
- Canonical source là releases/29a045ff871813a6d567ced36b23c4fc6f987ea7. Ba container API/web/worker đang running; đọc trực tiếp `/workspace/.helios-revision` trong từng container đều khớp SHA này. Runtime dùng node22 với source bind mount, không dùng image label làm bằng chứng phiên bản.
- Safari production Admin: phiên cũ hết hạn, đăng nhập lại bằng AutoFill admin đã lưu (không đổi hoặc lưu credential mới). Danh sách có1kỳ cũ; mở chi tiết và xem ba hàng tiêu đề, tab thông tin/công thức, nguồn Cập nhật thủ công, chưa gắn mẫu. Menu Chốt/Tính lại/Sửa bị khóa vì kỳ đang duyệt; không bỏ chốt hoặc đổi trạng thái để thử.
- Trang mẫu có0mẫu. Mở Tạo nhanh→Loại bảng lương, xem form cấu hình cột/nguồn/công thức/tách dòng/dữ liệu thử bằng AX và screenshot; bấm Hủy bỏ về danh sách vẫn0. Không lưu mẫu hay tạo kỳ QA trên production. Vì không có kỳ nháp có mẫu, **không nghiệm thu hộp Tính lại hoặc tiến độ tính thực tế trên production**; phần đó đã đạt qua Safari local QA theo các bước trên.
- Health20:14:52+07 trả200/statusok, database/redis/worker up, heartbeat20:14:48. Không còn blocker cửa sổ/đăng nhập/deploy. Phiên Safari để tại danh sách mẫu production; các tab Trial và tab log nhân viên giữ nguyên.
