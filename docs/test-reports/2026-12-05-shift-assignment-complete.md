# AT-31 — Phân ca theo Trial trực tiếp, nghiệm thu 05/12/2026

## Phạm vi hoàn thành

Đã bổ sung các phần còn thiếu của bản 8c3d694: kế hoạch phân ca lưu trong DB, ba kiểu nhóm/cá nhân/lưu động, bốn cách phân công, lịch tuần/chu kỳ không ngày kết thúc, nhiều ca/ngày, điều kiện VÀ/HOẶC, chức vụ, đính kèm máy/Cloud. Lịch được đọc chung bởi bảng phân ca, lịch cá nhân, bảng công, engine tính công, check-in và đơn nghỉ/đổi ca/làm thêm. Không đổi giao diện bảng công cá nhân.

Mẫu được xem trực tiếp bằng Safari, vai trò quản trị, tại `https://trial.1office.vn/apps/timekeep-attendance-assign/add`: dấu + → Phân ca mở trang riêng; thứ tự trường, kiểu/loại/phân công, điều kiện, bảng nhiều ca, cột lưu động, đính kèm và footer. Đã chọn thử nhiều ca trong cùng ô nhưng không lưu. Lưu động chỉ có ngày cố định/khoảng ngày. Không tạo/sửa dữ liệu Trial hoặc SRG.

Helios dùng các component lịch/select/checkbox/modal chung, nội dung 550px, trường 48px, hai section và thanh CẬP NHẬT/HỦY BỎ. Menu nổi không bị khung bảng cắt; tên dài xuống dòng. Bảng nhóm vừa khung, bảng cá nhân/lưu động có cuộn ngang. Hộp Cloud có tìm kiếm, trạng thái rỗng và đặt lại tìm kiếm khi mở lại.

## Thực hiện qua Safari localhost

Phiên Admin do chủ dự án đăng nhập tại localhost:3000. Tất cả thao tác tạo ca, lưu/sửa kế hoạch và tải/chọn tệp bên dưới đi qua giao diện. Truy vấn DB chỉ dùng xác minh độc lập sau đó.

Hồ sơ QA duy nhất được phân ca: `QA_CALC_1796197257345` — QA Nhân sự bảng tính, phòng ban gốc SRG. Hồ sơ cùng tên `QA_CALC_1796198597554` không nhận lịch thử. Không cấp tài khoản, đổi mật khẩu hoặc nhóm quyền.

| Ca kiểm thử | Kết quả đọc lại trên web |
|---|---|
| Nhóm, tuần, không ngày kết thúc | Lịch từ 05/12/2026, thứ Hai CA2; qua tháng 01/2027 vẫn có CA2 ở 04/01, 11/01, 18/01, 25/01. |
| Điều kiện HOẶC | Nhánh đầu mã QA_KHONG_KHOP, nhánh thứ hai đúng mã QA; lưu/mở lại giữ hai nhóm và đúng nhân sự vẫn nhận lịch. |
| Cá nhân, ngày cố định, nhiều ca | Ngày 12/12 có HC + QA_AT31_TOI; popup hiện đủ hai ca 08:00–17:00 và 17:00–21:00, mở lại form giữ hai lựa chọn. |
| Lưu động | Ngày 04/12, tới Phòng HCNS, vị trí HR Executive, tự động chấm công Có, ca QA_AT31_TOI; popup giữ thông tin hỗ trợ; phòng ban gốc vẫn SRG. |
| Kết quả tự động công | Bảng công 04/12 hiện 0.5, chi tiết 17:00–21:00 / 4 giờ; nhãn Tự động chấm công theo phân ca. Tab vân tay 0. DB xác nhận 240 phút, 0.5 công, raw log 0, punchCount 0, flag scheduled_auto_attendance. |
| Chu kỳ 3 ngày | Từ 15–18/12: N / QA_AT31_TOI / HC / N. Lưu/mở lại giữ chu kỳ. |
| Chuyển chu kỳ sang khoảng ngày | Cùng kế hoạch đổi sang khoảng: 15 QA_AT31_TOI, 16 Nghỉ thường/Hủy ca, 17 trống về HC. Không giữ khóa chu kỳ cũ. |
| Tự động lấy ca | Sau đó đặt 18/12 Tự động lấy ca, lưu thật; bảng TĐ và popup đúng nhãn, giải thích nhận diện từ giờ chấm thực tế. Đây là nhận diện ca, khác tùy chọn tự động công của lưu động. |
| Đính kèm máy | Sau xác nhận của chủ dự án, tải ảnh tổng hợp QA-AT31-attachment.png 68 byte qua hộp chọn tệp Safari. Lưu rồi mở lại vẫn có liên kết. |
| Đính kèm Cloud | Bỏ liên kết trong form, chọn lại chính tệp từ Cloud, lưu/mở lại giữ đúng một tệp. Mở liên kết hiển thị ảnh PNG 1×1. Tìm không khớp hiện Không tìm thấy tệp; đóng/mở lại trả danh sách. |
| Responsive | Safari 300% zoom trên cửa sổ khoảng 1817px, tương đương khoảng 605px CSS. Form, nút máy/Cloud, hộp Cloud và footer đều thao tác được; footer trên menu di động. Đã trả zoom 100%. Đây không phải kiểm thử thiết bị di động thật. |

Tạo thêm ca QA_AT31_TOI qua UI: 17:00–21:00, 4 giờ, 0.5 công, không mặc định/không nhận diện tự động. Giữ dữ liệu QA local để chủ dự án xem lại:

- `2d5bb709-6dad-401e-b03e-694b9d063a7c` — QA AT31 Lịch mở Safari 0512.
- `89ae0e3a-e84f-4a20-bcb8-81d98c51c21d` — QA AT31 Cá nhân nhiều ca Safari 0512.
- `f4076d86-f984-4dd4-84c9-560624fb3a18` — QA AT31 Lưu động Safari 0512.
- `4700e35a-caf6-4527-85ad-b48808f93d49` — QA AT31 Khoảng ngày Safari 0512 (ban đầu là chu kỳ).
- Tệp `462d064b-8688-4464-b38e-2d8bec818e14`, chỉ liên kết với kế hoạch khoảng ngày. Không xoá vật lý khi bỏ đính kèm.

Ô CA2 ngày 13/12 từ lượt QA trước vẫn còn nguyên. Dữ liệu production mã chấm công 23 và qa.e2e0512 không bị sửa.

## DB, quyền và nghiệp vụ

Migration cộng thêm `20261205100000_shift_assignment_plans`; đã áp riêng ở DB local5433 và ghi nhận migration, không chạy các migration payroll đang dở. Cần áp migration này khi triển khai, chưa triển khai VPS.

API `/shift-assignment-plans` có JWT + permission attendance-timesheets.manage; options/files/detail/save nối thật. Config kiểm tra kiểu, ngày, dòng, nhóm điều kiện, ca, giới hạn kích thước. Catalog và hồ sơ kiểm tra scope; ca trùng giờ, dòng mâu thuẫn nơi hỗ trợ, hồ sơ ngoài thời gian làm việc, kỳ chốt, hạn sửa và xung đột phiên bản bị chặn. Kế hoạch và audit ghi cùng transaction serializable. Scope được chụp khi lưu, không mở rộng sang người ngoài phạm vi đó. Kế hoạch nhóm áp động cho hồ sơ phù hợp trong phạm vi; kế hoạch mới hơn được ưu tiên, ô phân ca riêng mới hơn kế hoạch được ưu tiên lại.

File purpose riêng, owner UserAccount; Cloud chỉ liệt kê tệp phân ca của tài khoản hiện tại. Người quản lý khác chỉ đọc được tệp đã gắn với kế hoạch nằm hoàn toàn trong scope được phép; không tự lấy tệp người khác bằng ID để gắn mới. Có unit test policy.

Nhiều ca tính thành các khoảng riêng, không nhân đôi công/giờ tại điểm nối; phân bổ phép theo đoạn, làm thêm và override công ngày chỉ tính một lần. Lưu động tự động công chỉ sau khi ca kết thúc, không tạo vân tay giả. Worker quét ngày hiện tại/hôm trước mỗi 5 phút, giữ kiểm tra kỳ chốt trong luồng tính công.

## Kiểm tra tự động

- 327 test / 35 suite đạt trong worktree: shifts, attendance, leave rules/schedule, attendance requests, common files và scheduler mới.
- Root local chạy cùng bộ hồi quy: 319 test / 35 suite đạt (baseline DTO/LV khác worktree).
- API typecheck của worktree với Prisma client riêng và root đang chạy đều đạt.
- Web build production webpack đạt; ESLint file sửa không lỗi/cảnh báo mã mới (còn thông báo cấu hình pages directory có sẵn).
- DB roundtrip kế hoạch mở đến năm 2029 trong transaction rollback đạt, không để lại fixture của phép thử này.
- DB đọc lại dữ liệu Safari và tự động công đạt; feature audit strict và diff whitespace được kiểm tra trước commit.

Source thực thi local ở root được áp chọn lọc. Hai handler đơn từ của root có baseline DTO cũ hơn worktree: chỉ áp phần AT-31, giữ tính năng nghỉ bù có sẵn và không mang các trường DTO mới sang. WorkerModule giữ provider baseline của root. Root có nhiều thay đổi payroll dở, không stage/commit/reset chúng. Prisma root sinh từ schema root; worktree dùng client riêng để không làm hỏng môi trường dùng chung.

## Giới hạn đối chiếu

Đã hoàn thành phạm vi AT-31 và các thiếu sót nêu ở báo cáo trước. Không tuyên bố engine giống 1Office 100%: Trial không cho xem mã engine và không lưu dữ liệu mẫu để so công. Thứ Bảy lẻ/chẵn đang tính theo lần xuất hiện trong tháng; khác biệt nghiệp vụ giữa Nghỉ tuần và Nghỉ thường chưa chứng minh bằng bảng lương Trial (Helios lưu hai loại riêng, đều không có ca cố định). Loại ca Hành chính/Ca kíp là thuộc tính kế hoạch, không tự thay chính sách tính lương.

Trial có 126 trường điều kiện gồm trường tuỳ biến riêng; Helios chỉ đưa ra các trường thực có: phòng ban/vị trí/chức vụ/quản lý/mã/tên/mã chấm công/trạng thái/loại nhân sự/ngày vào/chính thức/nghỉ. Không tạo trường giả hoặc sao chép dữ liệu HR của Trial. Các toán tử VÀ/HOẶC/ngày tương đối có unit test; browser đã lưu HOẶC theo mã, chưa lưu thử mọi tổ hợp toán tử hay vai trò HCNS scope hẹp.

Mẫu bảng công tuỳ biến AT-26, cột tổng phép/bù/chuẩn và xuất Excel theo mẫu không thuộc AT-31, vẫn theo backlog riêng. Chưa thử ca đêm bằng máy chấm thật hoặc chạy chờ scheduler qua đêm thực tế; có hồi quy engine/scheduler và kết quả tự động công local. Chưa push/deploy.

GitNexus đã chạy impact trước sửa và cảnh báo CRITICAL ở các dịch vụ lịch/tính công/đơn từ và bảng phân ca. FTS không có, nhiều symbol mới UNKNOWN; call sites kiểm tra thủ công (Attachments → một form, Popover → một board). Board cuối báo 1 caller/184 flows/20 modules, có liên kết rộng không phản ánh riêng thay nhãn. detect_changes staged/compare main phải được soát trước commit; so main gồm toàn bộ baseline nhánh trước.

Kết quả detect_changes trước commit: staged 46 file / 30 symbol / 1082 flow CRITICAL; so main 627 file / 711 symbol / 1082 flow CRITICAL. FILE_PURPOSES là điểm dùng chung nên đồ thị trải rộng (lượt này chỉ thêm purpose mới). Đã cảnh báo và soát diff thủ công, bao gồm engine/leave/request integration; không sửa auth/payroll/env hoặc dependency. Không coi số flow là bằng chứng đã kiểm thử mọi luồng. Root API watcher 0 lỗi, Nest khởi động thành công; health database/redis/worker up. Dữ liệu Safari đọc lại có 4 kế hoạch, 9 audit và 1 file liên kết.

## Triển khai VPS theo yêu cầu tiếp theo

- Commit code `27368c9` đã push `origin/fix/AT-07-trial-shift-schedule`, triển khai tại chỗ lên `office.sunrockgroup.vn`, source hiện hữu `/opt/helios-office-test/source` (symlink đến `releases/au05-4bf5823`), từ `2ee3ea8` fast-forward đến bản mới. Không clone thêm source, không mang dữ liệu QA local lên production.
- Backup DB trước thay đổi `rollback-at31-27368c9/before.dump` 507KB/quyền600, giữ SHA cũ và API dist11MB. Prisma status xác nhận chỉ một migration chờ; đã deploy `20261205100000_shift_assignment_plans`. Generate client/build API, restart API+worker, build web webpack và TypeScript đạt, khởi động web18:01:43. Health công khai DB/Redis/worker up, login200, endpoint options chưa đăng nhập401; log xác nhận controller mới được đăng ký.
- Safari production: đăng nhập Admin bằng thông tin đã lưu trong Safari, không đọc/đổi mật khẩu. Bảng phân ca9hồ sơ tải thật; popup QA-E2E-0512 ngày06/12 giữ HC08:00–17:00, nguồn đơn DKC-2026-000002. Dấu +→Phân ca mở trang mới, menu đủ3kiểu; chuyển lưu động thấy đủ cột hỗ trợ/vị trí/tự động công, Cloud mở trạng thái rỗng qua API thật, HỦY BỎ; bảng công quản trị tải9hồ sơ đúng giao diện mới. Không lưu phân ca, upload, tính lại/chốt công hoặc sửa HR production trong lượt smoke này.
- Sau nghiệm thu đã dọn riêng web-next rollback763MB (artifact có thể build lại từ Git), giữ DB dump/API dist/SHA/source cũ/storage. Ổ còn9.1GB/87%, mọi container ứng dụng running. Bản sao web tức thời không còn; nếu cần về bản cũ phải checkout SHA cũ và build lại web. Còn giới hạn đối chiếu nghiệp vụ ghi trong báo cáo; chưa nghiệm thu lưu kế hoạch mới/máy chấm thật trên VPS.
