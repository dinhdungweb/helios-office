# Phase 4 — Hồ sơ mở rộng & hợp đồng: plan

Nhánh: `feat/phase-4`. Thiết kế (đã duyệt 2026-11-30): [employee-profile-contract.md](../design/employee-profile-contract.md). Phạm vi: `npm run audit:features -- --phase 4` (52 item, 12 done khi bắt đầu) + `PY-07`.

Đóng task nào chạy `npm run typecheck && npm run lint && npm run test && npm run audit:features -- --strict`; task có giao diện thì thử trên trình duyệt (hoặc giao Codex theo mẫu kiểm thử Phase 3b).

## Task

| # | Item | Việc | Kiểm tra | Trạng thái |
|---|---|---|---|---|
| 1 | CORE-21 | `PiiCipherService` (AES-256-GCM, AAD theo bảng + cột, xoay khoá), HMAC index, khoá `PII_ENCRYPTION_KEY` / `PII_INDEX_KEY`; khoá quyền mới `employees.sensitive.*`, `contracts.*`, `payroll.salary.*` | Unit: mã hoá / giải mã, IV khác nhau, sai AAD, xoay khoá, thiếu khoá ở production | ✅ 2026-12-01. Đã kiểm tra quyền và audit qua API thật, chạy thử chuyển dữ liệu cũ và xoay khóa trên DB riêng, xác minh đọc lại bằng khóa mới. |
| 2 | HR-12 → HR-16 | Sửa cấp bậc, nơi làm việc, danh mục kỷ luật, phúc lợi, gói phúc lợi | Unit + e2e guard | ✅ 2026-11-30: PATCH 5 danh mục (audit, lưu trữ / khôi phục), hộp thoại sửa dùng chung trên 5 trang cài đặt; 3 unit; thử API thật (sửa, lưu trữ, 401) |
| 3 | HR-23 → HR-26 | Người thân, bằng cấp, kinh nghiệm, ngân hàng, giấy tờ tuỳ thân + MST / BHXH; API + UI trong trang hồ sơ | Unit, e2e quyền (che số với người không có quyền) | ✅ 2026-11-30: 5 bảng + 2 cột mã hoá (migration `20261130030000_employee_records`), `apps/api/src/modules/employee-records/` (7 unit), khung trên tab Sơ yếu lý lịch. Thử API thật: DB chỉ có bản mã hoá, chính mình thấy đủ số, quản lý chỉ thấy `•••• 1234`, sửa không có quyền → 403. Giao diện chưa thử trên trình duyệt. Thêm item HR-37 |
| 4 | PY-07, CT-09 | Danh mục thành phần lương tối thiểu, hồ sơ lương theo ngày hiệu lực, `salaryAt` | Unit bảng trường hợp ngày biên | ✅ lưu theo dòng như 1Office (mục 4.6 đã sửa); CT-09 partial tới task 5 |
| 5 | CT-02 → CT-08, CT-12 | Loại hợp đồng, hợp đồng đầy đủ, gia hạn, chấm dứt, phụ lục, scan | Unit (chồng ngày, gia hạn, hết hạn) | ✅ không có bản nháp (như 1Office); trạng thái hết hạn đọc theo ngày, không cần job |
| 6 | — | Script chuyển `profileData` + form tạo hồ sơ gửi dữ liệu có cấu trúc | Chạy hai lần không trùng; không còn khoá nhạy cảm | ✅ API tách profileData + records có cấu trúc, `migrate:profile-data`, form tạo hồ sơ thêm/xoá dòng như 1Office |
| 7 | HR-18, HR-19 | Quá trình công tác tự ghi; đơn `personnel_decision` | Unit | ✅ module Quyết định như 1Office (4 loại: điều chuyển, bổ nhiệm, miễn nhiệm, điều chỉnh lương) |
| 8 | HR-17, AU-22 | Luồng nghỉ việc chung, job khoá tài khoản, nối LV-21 | Unit + thử API | ✅ 2026-12-01: Safari mở được form HR cho nghỉ. Thử API thật với tài khoản thử: lên lịch, chống trùng, hoàn tác, duyệt và hủy đơn thôi việc, khóa ngay và worker tự khóa. |
| 9 | HR-27, HR-28, CT-14 | Hồ sơ của tôi, đơn `profile_change`, hợp đồng của tôi | E2E quyền bản thân / HR / quản lý | ✅ 2026-12-01: API thử ba vai trò. Safari lưu liên hệ, gửi và duyệt ngày sinh, mở hợp đồng. Bật quy trình HCNS trước khi nhận đơn thật. |
| 10 | CT-10, CT-11, CT-13 | Mẫu hợp đồng, sinh .docx, cảnh báo hết hạn 30 / 15 / 7 ngày | Unit + job | ✅ 2026-12-01: Safari thử tải mẫu lên và sinh Word; API xác minh nội dung và quyền tải. Worker thật gửi đủ ba mốc và chống trùng. |
| 11 | HR-07, HR-20 → HR-22, HR-29, HR-31 → HR-34, HR-36, CT-15 | Phần còn lại: tài liệu, khen thưởng / kỷ luật / phúc lợi, import, danh bạ (gộp route chọn người), sinh nhật, tìm kiếm server, lịch sử hồ sơ, export hợp đồng | Unit + e2e guard | ✅ 2026-12-01. CT-15 đã thử trên Safari và xác minh file Excel từ worker thật, quyền của nhân viên thử và audit. |

## Tiêu chí hoàn thành (roadmap)

HR quản lý trọn vòng đời một nhân sự: tạo hồ sơ → ký hợp đồng → điều chuyển → gia hạn → nghỉ việc.

Đạt nghiệm thu cục bộ ngày 01/12/2026 trên cùng một hồ sơ. [Kết quả và nội dung PR](../test-reports/phase-4-acceptance.md).
