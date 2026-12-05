# Bàn giao phiên làm việc

Đọc file này trước tiên khi bắt đầu một phiên mới (máy mới, người mới, hoặc Claude Code ở phiên khác). Cập nhật nó mỗi khi dừng giữa chừng. Cập nhật lần cuối: 2026-12-05.

## Đang ở đâu

- **05/12 — LV-03 / CORE-29 đã deploy 2ee3ea8, chờ đăng nhập lại để nghiệm thu production:** tách khu cá nhân `/user?customMenu=approval-approval`, một tab Tất cả lấy mine, giữ sidebar/bộ lọc qua chi tiết/workflow/tạo/sửa/lưu/hủy/liên quan; HRM module riêng. Safari local Khang đã thử trọn vòng với DC-2026-000049, lưu lại nháp/hủy form trống/link 10+đề xuất/module riêng. 5 URL test/typecheck/build/lint/audit strict đạt; detect staged 19 file/44 symbol/75 process CRITICAL đã cảnh báo trước sửa. Code push; VPS cập nhật tại chỗ lúc 12:50:05, web build/health/login200 đạt. Không sửa backend/quyền/mật khẩu/SRG hoặc clone source. Giữ `/opt/helios-office-test/rollback-lv-personal-2ee3ea8/web-next` tới khi UI production đạt; ổ 8,5GB/88%. Khi Safari browserqfl tải lại, phiên hết hạn về login. Đã hỏi người dùng đăng nhập lại, đang chờ câu trả lời async; mật khẩu do họ đặt nên không đoán/reset. Cần tiếp tục Safari riêng tư UUID 8D01EE3E-05AF-4EF9-BE03-A6F2F1550707 sau họ báo đăng nhập, thử home→Đơn từ→chi tiết/workflow/sửa/hủy/quay lại, rồi dọn build dự phòng tái tạo được và ghi docs/push. API4206/web3206 đã dừng, tab local đóng. Production HEAD2ee3ea8, worktree riêng nhánh fix/LV-03-employee-request-ui; không trộn root PY-06.

- **05/12 — LV-03 / CORE-29 đang triển khai bản sửa khu cá nhân:** đã xem đúng phiên nhân viên SRG (chỉ đọc). Code worktree fix/LV-03-employee-request-ui tách `/user?customMenu=approval-approval` không redirect; một tab Tất cả lấy mine, giữ sidebar cá nhân; HRM route giữ module riêng. Context/back whitelist giữ danh sách/bộ lọc qua chi tiết/workflow/tạo/sửa/lưu/hủy/liên quan. Safari local Khang đã thử lọc DC-2026-000049 → chi tiết/workflow → sửa/lưu lại nháp thử → Đóng giữ bộ lọc; mở form nghỉ/hủy không tạo đơn; xem link đủ 10+đề xuất và module riêng. Không gửi duyệt, không sửa SRG/quyền/mật khẩu. 5 URL test/typecheck/lint đạt (5 cảnh báo cũ). GitNexus impact đã cảnh báo CRITICAL khung/shared save/footer/refresh, HIGH URL/liên quan trước edit. Đang build/audit/detect/push và deploy tại source VPS hiện tại; production vẫn 0d5c061 tới khi ghi deploy thành công. Web local3206 đã dừng để build cuối, API4206 còn chạy. Giữ các thay đổi dở root PY-06.

- **05/12 — LV-03 / CORE-29: đã xem phiên nhân viên SRG, chỉ đọc theo yêu cầu.** Chrome `srg.1office.vn`, tài khoản Đặng Đình Dũng (hồ sơ hiển thị chức vụ Nhân viên Fulltime): Trang chủ `/user` → sidebar Đơn từ `/user?customMenu=approval-approval` giữ sidebar cá nhân Trang chủ/Công/Lương/Đơn từ/Hồ sơ/Vay. Danh sách chỉ có Tất cả (59), các dòng đang hiển thị thuộc chính hồ sơ; không có các hộp duyệt của phiên Tổng Giám đốc Trial. Mở loại đơn chỉ lọc danh sách và vẫn giữ sidebar cá nhân; mở chi tiết bằng tên nhân sự và tab Quy trình duyệt cũng giữ sidebar cá nhân, URL mang customMenu=user%3FcustomMenu%3Dapproval-approval. Sidebar Đơn từ về danh sách cá nhân. Đã so sánh launcher HRM → Đơn từ `/apps/approval`: sidebar phân hệ Dashboard/Đơn từ nhưng danh sách vẫn 59 đơn của tài khoản. Phân biệt ngữ cảnh điều hướng với quyền dữ liệu; không gọi đây là cấp quyền admin. Nút Cài đặt hiện ở SRG nhưng chưa mở/chưa xác minh quyền. Dấu + không mở menu trong lượt thao tác này, chưa nghiệm thu form tạo bằng vai trò này. Không nhập dữ liệu, mở Sửa, tạo/lưu/gửi/duyệt hoặc thay đổi cấu hình SRG; kết thúc tại danh sách cá nhân, số đếm vẫn 59. Không sửa code/deploy trong lượt chỉ xem này. Lỗi Helios mất sidebar cá nhân vẫn cần sửa; production 0d5c061, worktree fix/LV-03-employee-request-ui HEAD 7c26b3a. Câu hỏi phiên nhân viên đã được người dùng đáp bằng phiên SRG, không còn chờ đăng nhập.

- **05/12 — LV-03 / CORE-29: mở lại nghiệm thu điểm vào cá nhân theo phản hồi người dùng.** Bản 0d5c061 chỉ sửa hộp mine, chưa sửa việc mất thanh bên cá nhân. Đã quan sát Chrome Trial với Lê Việt Thắng / Tổng Giám đốc: Trang cá nhân → Đơn từ giữ thanh bên Trang chủ/Hồ sơ/Công/Đơn từ/Lương ở `/user?customMenu=approval-approval`; tạo đơn từ dấu + chuyển sang form `/apps/approval-leave-leave/add` với thanh bên phân hệ, HỦY BỎ quay lại trang cá nhân. Không lưu/submit Trial. Helios `UserRequests` redirect đến `/user/requests`; `UserFrame` ép mọi activeModule=requests sang ModuleSidebar, nên danh sách cá nhân mất khung cá nhân. Chưa sửa code theo suy đoán quyền: đã hỏi người dùng mở phiên Trial nhân viên thường (phiên hiện có là Tổng Giám đốc), đang chờ phản hồi. Không kết luận đã nghiệm thu đúng vai trò nhân viên Trial. Khi có phiên: theo luồng vào/list/create/cancel/detail/back bằng tài khoản đó rồi sửa theo quan sát, impact GitNexus trước symbol edit. Worktree fix/LV-03-employee-request-ui HEAD 7c26b3a, production vẫn 0d5c061. Không đụng root PY-06 và không clone source VPS mới.

- **05/12 — LV-03 / LV-17…LV-35 đã triển khai:** worktree `/Users/dinhdung/dev/helios-office-lv-ui`, nhánh `fix/LV-03-employee-request-ui`, code `0d5c061` (nền a6fc471 giữ AU account/password), deploy tại source VPS 157 hiện tại lúc 11:46. Không trộn vào root PY-06 đang có nhiều thay đổi dở. Đã đối chiếu live Trial đủ 10 mẫu, sửa điểm vào nhân viên về mine, từng form và shared controls/đính kèm/liên kết/footer, API mẫu ca/chế độ/chi tiết. 319 unit + 9 scope e2e, typecheck/build API/web, audit strict đạt; lint 0 lỗi/8 cảnh báo. Safari local thử 10+đề xuất và responsive ~1810/830/570px. Safari production browserqfl đã mở đủ 10+đề xuất, xác nhận mine mặc định/menu đúng quyền, lưu nháp GT-2026-000001 qua UI (id bfcaa4e3-fdca-4544-8c4c-4fca9c5d9ba5), chi tiết/Sửa đúng hồ sơ QA-FIRST-0512 và 08:00/17:00, lý do/mô tả riêng, sidebar về hộp cá nhân thấy đơn. Không gửi duyệt, không đổi mật khẩu/quyền. Mẫu làm theo chế độ cần cấu hình lý do trước khi gửi. Người dùng đã trả điều khiển Safari, không còn câu hỏi chờ. Đã dọn riêng rollback/resume build 757MB sau kiểm chứng, health up, còn 9,3GB (86%); giữ DB before-lv03-0d5c061.dump và source dự phòng cũ/storage. Local API4206/web3206 đã dừng, không dừng dịch vụ root/AU05. Phạm vi và giới hạn tại docs/test-reports/2026-12-05-employee-request-ui.md trong worktree này; không kết luận pixel-identical/full nghiệp vụ Trial hoặc đã gửi/duyệt tất cả loại production.

- **AU-04 đã triển khai 18:28 ngày 04/12:** commit `d99683e` lên office.sunrockgroup.vn trong source hiện tại, không clone thêm release. Web build webpack thành công, container web chạy, health DB/Redis/worker up. Safari xác nhận chi tiết, sửa và hộp đổi nhóm đều hiển thị `23qnscc`; chỉ mở/hủy, không lưu thay đổi quyền. Đã dọn `.next-before-au04-d99683e` (build tái tạo được), ổ còn 9.7GB. Keycloak không khóa tạm (`disabled=false`, numFailures=0). Người dùng xác nhận thử trên web office nhưng chưa gửi nội dung lỗi; chưa nghiệm thu đăng nhập account này vì không có mật khẩu và chưa đổi mật khẩu. Chỉ kết luận lỗi hiển thị username đã sửa, chưa kết luận lỗi đăng nhập đã hết. Lưu ý detail-board vẫn có dữ liệu thiết bị/token/lịch sử mẫu từ bản cũ; không dùng các dòng đó làm bằng chứng xác thực.

- **AU-04 / AU-05 — Điều tra đăng nhập QA-CC-23:** chủ dự án đã tự cấp tài khoản `23qnscc`, id `b1df1f88-01bd-4942-bd0f-bbbaee279ced`, gắn đúng employee `2f04e672-fc72-42c6-a885-e19380b60ebe`. DB và Keycloak server xác nhận active/enabled, `UPDATE_PASSWORD`, `passwordResetRequired=true`, `inviteEmailRequested=false`, chưa gửi email. Chưa xác định lỗi đăng nhập cụ thể; đang hỏi thông báo lỗi và nơi đăng nhập, không hỏi mật khẩu. Safari có một tab localhost báo credentials, chưa đủ để kết luận người dùng đăng nhập nhầm môi trường. Đã đối chiếu Trial chi tiết user 8122: Tài khoản hiển thị username thật, email riêng. Đang sửa ba hàm `accountLogin` (chi tiết/sửa/đổi nhóm) để ưu tiên `account.username`; trước đó suy từ email thành dungmaster7. Không thay đổi mật khẩu/quyền.

- **AU-04 / AU-05 / AU-06 / HR-03:** đã triển khai code cấp tài khoản theo Trial ở worktree `/Users/dinhdung/dev/helios-office-au05`, nhánh `feat/AU-05-trial-account-activation` (nền `30c7369`). Đã kiểm tra Safari hai điểm vào, menu/nhóm/lịch/Escape/hủy và 1809/824/574px; API/Keycloak/DB dev thật đã thử cấp, đổi mật khẩu lần đầu, đăng nhập, quyền, đóng và kích hoạt theo ngày. 63 test, typecheck, build và audit đạt. Đã triển khai commit `4bf5823` lúc 17:52 ngày 04/12 trên server `157.66.81.25`; `/opt/helios-office-test/source` trỏ đến `releases/au05-4bf5823`. Giữ bản cũ `source-before-au05-4bf5823` và DB `before-au05-4bf5823.dump`. API/web/worker và health đã đạt, Safari server đã xác nhận hai điểm mở form với QA-CC-23 và bỏ/chọn lại nhóm. Bản dev thử dùng cổng web 3205/API 4205 (loopback), không chạm tiến độ dở trong worktree chính. Xem tiến độ 04/12 để biết khác biệt email/giá/cấp từng hồ sơ và phần chưa nghiệm thu SMTP/HCNS thường.
- **QA máy chấm công server test:** hồ sơ `QA-CC-23`, tên **QA Nhân sự chấm công 23**, mã chấm công `23`, id `2f04e672-fc72-42c6-a885-e19380b60ebe` đã tạo trước đó trên `office.sunrockgroup.vn`. Giữ để chủ dự án test máy thật; hiện chưa có tài khoản và email; đã hỏi người dùng email nhận liên kết đặt mật khẩu và xác nhận nhóm Nhân viên trước bước cấp quyền mới. Không dùng các hồ sơ QA dev thay cho hồ sơ này.

- **`main`:** Phase 0–3 đã đóng (Phase 3 đóng 2026-11-30). Phase 2 có 33/33 item `done` nhưng chưa đóng: còn task 24 (đối chiếu một tháng log máy chấm công thật với bảng HR tính tay), xem `docs/plans/phase-2.md`.
- **Kiểm thử giao diện Phase 3b:** Codex, PR #7, `docs/test-reports/phase-3b-ui.md` (25/26 PASS; lỗi bộ lọc loại đơn đã sửa ở nhánh `fix/LV-03-type-filter`).
- **Môi trường Codex riêng:** thư mục `../helios-office-task10`, DB `helios_task10`, Redis db 10, realm `helios-office-task10`, API :4100, web :3100.
- **Phase 4 (hồ sơ mở rộng & hợp đồng):** hoàn tất 53/53 mục và đã nghiệm thu cục bộ. Đang chờ review [PR #9](https://github.com/dinhdungweb/helios-office/pull/9) từ `feat/phase-4` vào `main`. CORE-21 đã thử chuyển dữ liệu, xoay khóa, quyền và audit bằng dữ liệu thử. CT-15 đã thử nhập và xuất Excel trên Safari với HCNS, xác minh file xuất trên MinIO và audit qua DB. Task 10 đã áp migration dev, thử Safari luồng mẫu và bảng hết hạn, đọc nội dung Word qua MinIO và thử worker ở các mốc 30/15/7 ngày. Task 9 đã thử trên Safari luồng lưu liên hệ, gửi và duyệt ngày sinh, xem hợp đồng. API đã thử quyền bản thân / HCNS / quản lý và dọn dữ liệu thử. Task 7 commit `9c082e0`; mở form hồ sơ và chi tiết quyết định trên Safari, thử tạo → duyệt → áp dụng quyết định điều chuyển → đọc lịch sử qua API với hồ sơ thử riêng. Task 8 đã thử form HR, hai nguồn lập lịch, hoàn tác và khóa tài khoản qua API và worker.
- **Bản sửa UI theo 1Office:** commit `a5078a3` đã push lên nhánh riêng `fix/AP-17-request-ui`.
- **CORE-29:** đã đối chiếu bảng chức năng WORKPLACE/HRM và thanh bên trên Safari. Nhân sự, Đơn từ, Chấm công quản lý và Lương có thanh bên riêng. Tùy chỉnh bật tắt và sắp thứ tự lưu theo tài khoản và phân hệ. Ngày nghỉ mở bảng tổng hợp phép, Cảnh báo của Đơn từ đọc engine theo quyền. Đã thử điều hướng, lưu và phục hồi cài đặt. Các mục chưa có nghiệp vụ đang tắt. Xem [tiến độ 03/12](progress-changelog.md#2026-12-03).
- **LV-03 / LV-04 / AP-14 / AP-18:** đã đối chiếu luồng thao tác 1Office trước khi sửa. Danh sách Đơn từ có hộp theo quyền, số đếm, năm, lọc, cột tùy chỉnh, checkbox, thanh hành động và CSV. Chi tiết có chế độ Mặc định, Trượt qua, Chia đôi với tab Quy trình duyệt từ bảng. Đã thử Safari và API dev. Nhãn và Import hàng loạt còn mở. Xem [tiến độ 03/12](progress-changelog.md#2026-12-03).
- **PY-03 / PY-06:** tạo kỳ nháp theo tháng từ phiên bản mẫu đã chọn. Có thể lấy danh sách nhân sự từ bảng công đã chốt. Sửa trong menu danh sách và chi tiết đều mở trang riêng. Có lưu tên, từ khóa, ngày chi, quản lý, theo dõi, mô tả, hiển thị phiếu và tiêu đề cột. Migration `20261202175000_payroll_cycle_configuration` đã áp ở DB dev. Còn đồng bộ số công để tính tự động, quyền xem riêng, liên kết tổng hợp và sửa công thức tại kỳ.
- **PY-01 / PY-06 / PY-10 / PY-15 / PY-17 / PY-22 / PY-23 / PY-24:** Cài đặt lương đã nối duyệt qua engine, công bố, phản hồi HCNS, khóa API, mã và danh mục sản phẩm khoán, nhân sự kiêm nhiệm. Tạo kỳ có thể lấy người từ bảng công đã chốt theo tháng. Đối tượng, sản lượng, tổng hợp và thông báo phiếu đã tiếp tục ở mốc PY-16 / PY-22 / PY-25. Còn dùng API cùng hệ thống ngoài. Xem [tiến độ 03/12](progress-changelog.md#2026-12-03).
- **PY-16 / PY-22 / PY-25:** Sản phẩm có đối tượng áp dụng. Khi mẫu dùng nguồn **Tiền sản lượng**, kỳ có tab **Sản lượng** và công thức nhận giá trị theo giai đoạn. **Lương → Báo cáo** tổng hợp kỳ của hai công ty hoặc nhiều hơn trong cùng tháng, xem riêng từng tiền tệ và dòng kỳ nguồn. Thông báo có hàng đợi bền vững, email qua SMTP, và gửi bổ sung cho kỳ cũ đã công bố. Đã áp migration `20261203130000_payroll_piecework_consolidation_notices`, thử Safari cùng API, worker và SMTP cục bộ. Còn đối chiếu dữ liệu chi trả, SMTP và client tích hợp triển khai. Xem [tiến độ 03/12](progress-changelog.md#2026-12-03).
- **PY-18:** đã có nhập tạo kỳ từ Excel, lịch sử, nhập giá trị và ghi chú vào kỳ nháp theo mã nhân sự. Import giá trị tính lại cột phụ thuộc. Ghi chú mã hóa và quyền xem theo nhân sự. Hai form đã kiểm tra Safari, ghi dữ liệu đã thử qua API dev. Còn Import nguồn dữ liệu cho các hàm `GET_DATA_VALUE`, `SUM_DATA_VALUE` và tương tự. Migration `20261202165500_payroll_field_notes` đã áp ở DB dev.
- **PY-03 / PY-04 / PY-08 / PY-21:** đã nối Xóa mềm kỳ nháp, Tính lại các dòng có đầu vào đã lưu, Lịch sử cập nhật nhân sự, Lịch sử hoạt động, sắp xếp tab và nhóm tác vụ theo tài khoản. Migration `20261202164500_payroll_cycle_soft_delete` đã áp ở DB dev. Đã thử Safari và API. Còn Biểu mẫu, Cấu hình cột, Nhân bản và Chọn từ drive khác. Trial báo thiếu quyền mở Cấu hình cột và Nhân bản. Xem [bảng đối chiếu phân hệ Lương](test-reports/phase-5-payroll-parity.md).
- **PY-04 / PY-09 / PY-10 / PY-15 / PY-20 / PY-21:** chi tiết kỳ có Tổng hợp lương theo cột số, cây phòng ban và Làm tròn, Dashboard kỳ, xem trước Phiếu lương, chọn và xóa nhân sự, Chốt/Bỏ chốt, Duyệt/Công bố, Sửa cấu hình và Tải lên trực tiếp. Còn Cơ cấu lương theo cột cấu hình và xuất phiếu hàng loạt.
- **PY-08 / PY-09:** menu chuột phải trên tên nhân sự có Tính toán lại từ đầu vào đã lưu và Sửa số liệu. Kỳ nháp tính theo mẫu hỗ trợ sửa trực tiếp ô nguồn nhập và ô công thức khi có một dòng tính. Ô tổng hợp nhiều dòng chỉ hiển thị. Nút đầu dòng mở khung Chi tiết lương bên phải. Đã thử Safari và API bằng dữ liệu giả lập. Migration `20261202143000_payroll_calculation_snapshot` đã áp ở DB dev. Còn đối chiếu thao tác tách dòng trên mẫu, nối nguồn tự động, công chuẩn, điều chỉnh, tính hàng loạt và sửa cột Excel.

## Nguồn sự thật

| Cần biết | Đọc |
|---|---|
| Phạm vi và trạng thái từng chức năng | `docs/backlog.yaml` (`npm run audit:features`, thêm `-- --phase 3`) |
| Thứ tự phase, điều kiện bắt đầu / đóng | `docs/roadmap.md` |
| Task chi tiết của phase đang làm | `docs/plans/phase-4.md` |
| Thiết kế hồ sơ / hợp đồng / mã hoá (Phase 4) | `docs/design/employee-profile-contract.md` |
| Thiết kế engine phê duyệt (đã duyệt cùng mục 13) | `docs/design/approval-engine.md` |
| Đã làm gì, theo ngày | `docs/progress-changelog.md` |
| Quy tắc làm việc trong repo | `CLAUDE.md` / `AGENTS.md` |

## Việc tiếp theo (theo thứ tự)

1. **Review PR Phase 4.** Đã nghiệm thu trên cùng hồ sơ thử (tạo hồ sơ → lập hợp đồng → điều chuyển → gia hạn → nghỉ việc). Kết quả và lỗi đã sửa nằm ở [báo cáo nghiệm thu](test-reports/phase-4-acceptance.md). Phụ lục hợp đồng hiện ghi điều khoản vào quá trình công tác. Áp điều khoản vào hồ sơ vẫn còn mở, riêng quyết định điều chuyển đã có.
   - HR-34 thêm tab **Lịch sử thay đổi** trên hồ sơ quản lý. API kiểm tra `employees.department.manage` trong phạm vi. Chỉ các giá trị công việc nằm trong danh sách cho phép được hiển thị trước và sau.
   - HR-33 đã chuyển phản hồi mặc định của `GET /employees` sang phân trang. Các màn cần mảng cũ dùng `?view=legacy`. Bộ lọc hồ sơ nằm trên URL và cũng được áp dụng khi export.
   - Để dùng đơn Task 9, quản trị mở Cài đặt quy trình duyệt, bật loại “Đề nghị cập nhật hồ sơ” và chỉ định HCNS có quyền trong phạm vi. Đơn giấy tờ, thuế, BHXH và tài khoản ngân hàng cần quyền quản lý dữ liệu nhạy cảm. Giao diện cấu hình loại mới còn cần kiểm tra trực tiếp trên Safari.
   - Điểm UX còn theo dõi từ task 7: khung "Chuyển tiếp duyệt" mở mặc định, ô chọn kiểu trình duyệt kéo hết chiều ngang và người lập quyết định có thể chọn chính mình.
   - Engine: bước duyệt có thể không có người nhận khi người lập không có quản lý và admin dự phòng không gắn hồ sơ (gặp khi thử quyết định do Hải Anh lập) — cần cấu hình quy trình cho loại "Quyết định nhân sự" hoặc gắn admin với một hồ sơ. Trước khi làm UI: xem chức năng tương ứng trên https://trial.1office.vn/ (Claude in Chrome, trình duyệt "Browser 2" — máy khác, đã đăng nhập 1Office). Thử giao diện local trên "Browser 1" (máy này, http://localhost:3000, tài khoản thử trong .env).
   - Môi trường thật: chạy `npm run migrate:profile-data -w @helios/api -- --dry-run` trên bản sao DB trước, rồi chạy thật. Thoát mã 1 nếu còn hồ sơ trùng số (HR xử lý rồi chạy lại).
2. Chủ dự án xác nhận OT tính theo giờ duyệt. Đối chiếu giờ chấm và đổi ca với đồng nghiệp vẫn còn mở. HR-32 đã chuyển các bộ chọn người sang `GET /directory`. Hai route cũ dùng chung truy vấn tới khi dọn ở Phase 9.
3. Chưa gửi thử email quy trình qua SMTP thật (AP-26).
4. **Đóng Phase 2** khi có dữ liệu thật cho task 24. Ngày 02/12/2026 chưa có máy chấm công và bảng tính tay của HR. Trong lúc chờ, rà soát [bản nháp thiết kế Phase 5](design/payroll.md) trên nhánh `docs/phase-5-payroll-design`.

## Dựng môi trường trên máy mới

```bash
git clone https://github.com/dinhdungweb/helios-office.git
cd helios-office
# .env KHÔNG có trong git (chứa secret): chép tay từ máy cũ vào thư mục gốc repo.
npm install
docker compose up -d postgres redis keycloak minio
npm run prisma:generate
cd apps/api && npx prisma migrate deploy && cd ../..
npm run db:seed
npm run keycloak:bootstrap
npm run dev            # web :3000, API :4000, worker
```

- Tài khoản thử (mật khẩu `KEYCLOAK_SEED_PASSWORD` trong `.env`, mặc định `Welcome@123`): `admin` (system admin, không gắn hồ sơ nhân sự), `khanglm` (trưởng phòng Bán hàng online), `haianh` (trưởng phòng HCNS).
- **DB trên máy mới là DB mới**: dữ liệu thử trên máy Windows không đi theo (quy trình NP-HCNS / NP-NAM, các đơn NP-2026-000003 → 000005, quản lý trực tiếp của Khang = Hải Anh). Muốn thử luồng duyệt thì đặt quản lý trực tiếp cho `khanglm` hoặc tạo quy trình duyệt cho Đơn xin nghỉ (Nhân sự → Cài đặt → Quy trình duyệt). Trong seed không ai vừa có quyền quản trị quy trình vừa gắn hồ sơ nhân sự, nên đơn không có người duyệt sẽ bị đánh dấu "cần kiểm tra".
- Worker cộng phép năm mỗi giờ: muốn có số dư thì để `npm run dev` chạy worker ít nhất 1 phút.

## Quy ước đã thống nhất với chủ dự án

- **Kiểm tra UI trước khi báo xong.** Với mỗi thay đổi ảnh hưởng đến giao diện, mở bản chạy trên Safari, xem lại bố cục và thao tác trực tiếp qua luồng vừa sửa. Báo rõ những gì đã kiểm tra và phần nào chưa kiểm tra được.
- **Trả lời bằng tiếng Việt** (tên kỹ thuật giữ nguyên).
- **HCNS là nhóm quyền, không phải khu riêng**: màn hình HR đặt trong phân hệ, ẩn hiện theo quyền như 1Office; `/hcns` không dùng nữa.
- **UI và chức năng theo 1Office Trial.** Trước mỗi thay đổi, mở chức năng tương ứng trên https://trial.1office.vn/ với vai trò phù hợp. Bám theo bố cục, vị trí nút, thứ tự thao tác, trường nhập, menu nổi và quyền thực tế. Kiểm tra trên Safari theo cùng luồng và ghi rõ các khác biệt còn lại. Xem quy tắc trong `AGENTS.md`.
- **Cài đặt nằm trong phân hệ của nó** (như 1Office): ví dụ Đơn từ → Cài đặt → Loại nghỉ, Công → Cài đặt. Không đưa vào Cài đặt Nhân sự.
- Thiết kế Phase 3: đã đồng ý toàn bộ đề xuất ở mục 13 của `docs/design/approval-engine.md` (VÀ trong nhóm / HOẶC giữa nhóm; không có quy trình thì quản lý trực tiếp duyệt; người duyệt trùng người tạo thì bỏ qua, bước cuối thì lên cấp trên; gửi lại thì chạy từ đầu; thời hạn theo giờ đồng hồ; 12 ngày phép + thâm niên, tồn hết hạn 31/03, thử việc chưa dùng được, cấm vượt quỹ; nhân viên không tự huỷ đơn đã duyệt).

## Mẹo đã rút ra

- `nest start --watch` (trong `npm run dev`) có lúc không nạp lại sau khi đổi nhánh: route mới trả 404 dù `dist` đã build. Chạy thử bằng một bản API tạm: `cd apps/api && API_PORT=4050 node dist/main`.

- `note` trong `docs/backlog.yaml` luôn đặt trong ngoặc kép (dấu `: ` làm hỏng YAML). Chạy `npm run audit:features -- --strict` sau mỗi lần sửa backlog.
- Lọc kết quả Jest bằng `grep -E "Tests:|Suites:|failed to run"`; Jest báo "worker ran out of memory" là do máy thiếu RAM, chạy lại với `--runInBand`.
- Không xoá `.next` / `dist` và không chạy `npm run build` khi `npm run dev` đang chạy. Nếu Next báo lỗi lạ (Module not found với package đã cài, "Manifest file is empty", "adapterFn is not a function") thì cache dev hỏng: dừng dev rồi xoá `apps/web/.next/dev`.
- Trang thiết kế quy trình (`approval-workflow-create-board.tsx`, ~2.800 dòng) biên dịch lần đầu rất lâu; máy ít RAM có thể làm treo trình duyệt / dev server.
- Script sửa file có ký tự `\` hoặc regex: viết ra file `.cjs` rồi chạy bằng `node`, không dùng heredoc / `node -e` (Git Bash nuốt dấu `\`).
- Cấu hình node trong sơ đồ quy trình: màn thiết kế gửi `config` / `conditions`; server chuẩn hoá về `approvalConfig` / `notificationConfig` / `emailConfig` / `conditionSlots` (`apps/api/src/modules/approvals/engine/flow.ts`).

## PR

- Tiêu đề: `Phase 2 (chấm công) + Phase 3a (engine phê duyệt, nghỉ phép)`.
- Nội dung chính:
  - Phase 2: các phần đã làm, chưa đóng vì còn task 24.
  - Phase 3a: engine phê duyệt, quy trình, nghỉ phép, bảng công, giao diện Đơn từ.
  - Cần chú ý khi review:
    - Migration `20261126010000_approval_engine` chép `LeaveRequest` sang `Request` rồi xoá bảng cũ, xoá `ApprovalRequest`; nên sao lưu DB trước khi áp.
    - `GET /approvals` giờ chỉ cần đăng nhập; quyền duyệt là "được giao ở bước".
    - Đã sửa lỗi định dạng `config` của màn thiết kế.
    - Sửa tay của HR không còn đụng tới ngày nghỉ theo đơn.
  - Kiểm tra: số liệu ở mục "Đang ở đâu". CI GitHub chưa chạy được vì tài khoản bị khoá billing.
  - Chưa làm: Phase 3b.
