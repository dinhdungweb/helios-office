# AT-35 / LV-27 — Nghiệm thu ứng phép và khấu trừ qua Safari

Ngày07/12/2026, localhost3000/API4000, Admin; code chính sách `ac2d028`, nhánh `feat/AT-35-leave-policies`. **Hai ca nghiệp vụ ứng và khấu trừ đã đạt qua UI.** Lỗi gửi lại nháp tạo hộ phát hiện khi nghiệm thu đã sửa và kiểm tra đạt trên Safari. Dữ liệu thử đã được dọn qua giao diện. Chưa push/deploy.

## Phạm vi và dữ liệu thử

Mọi bước tạo hợp đồng, gắn hồ sơ, lưu chính sách, tạo/gửi/duyệt/hủy đơn, tính lại và gỡ chính sách đều làm bằng Safari. Không ghi API/DB thay thao tác người dùng. Không đổi mật khẩu/nhóm quyền, không tạo tài khoản, không ghi Trial/SRG production hay hồ sơ23.

- Chủ đơn: QA_CALC_1796197257345, employeeId `d159b95f-5ed4-49b3-a4bd-b869e24d20b5`, vào01/10/2026, quỹ2026 ban đầu3.
- Admin local ban đầu không gắn hồ sơ nên không có menu Tạo hộ. Đã gắn tạm với hồ sơ QA_CALC_1796198597554 qua Nhân sự → Sửa → Liên kết tài khoản → Admin. Không đổi nhóm/quyền. Đã tháo liên kết qua cùng form sau kiểm thử; danh sách xác nhận tài khoản HOffice của QA này trở về “—”.
- Hợp đồng giả `QA-AT35-0712`, id `af4fede1-6b51-4da8-a315-5e29ad7e7422`, không xác định thời hạn, hiệu lực01/10/2026, hồ sơ đúngQA_...345. Không lương/scan/ký số; mô tả rõ giả lập localhost. Tạo qua Tạo nhanh → Hợp đồng lao động; chi tiết đã xác nhận Đang hiệu lực. Sau QA đã Thanh lý qua UI ngày 07/12/2026, lý do “Quyết định chấm dứt HĐLĐ”, ghi chú nêu rõ hợp đồng giả lập localhost. Tải lại chi tiết xác nhận **Đã thanh lý**. Hồ sơ nhân sự vẫn đang làm việc; không đặt ngày nghỉ việc.

## Ứng phép — ĐẠT

1. Chính sách chỉ1QA, từ12/2026, annual12, Đầu tháng, ứng tùy chỉnh2, đủ1tháng hợp đồng. Bảng phép: phép thực3, ứng2, khả dụng5.
2. Tắt ứng và lưu; form Tạo hộ → Đơn xin nghỉ → QA_...345 → Nghỉ phép năm →07–10/12 (4ngày theo lịch ca) báo “Không đủ nghỉ phép năm năm2026: còn3ngày, đơn cần4ngày”, khóa GỬI DUYỆT.
3. Bật lại ứng2 và lưu; thay ngày trên form để xem lại: khả dụng5, đơn4, sau đơn còn1.
4. Gửi trực tiếp **NP-2026-000051**, id `873b3f63-ef4e-439d-8415-ded7474a9b33`,09:37 → Chờ duyệt. Quy trình mặc định Quản lý trực tiếp, không có quản lý nên giao hồ sơ Admin QA qua fallback; popup ghi nguồn “quản trị quy trình (không tìm được người duyệt)”.
5. Khi còn chờ, mở form khác cùngQA, ngày11/12 không trùng: chỉ còn1ngày khả dụng, nghỉ1sauđơn0. **Bốn ngày được giữ khi pending.** Không lưu form kiểm tra này; form trùng07/12 cũng bị chặn và báo đúng mãNP51.
6. Admin QA bấm Duyệt09:39 → Đã duyệt, lịch sử ghi người duyệt/bước và Hệ thống Quy trình kết thúc. Bảng phép: granted3, used4, thực còn-1, ứng2, tổng khả dụng1. Tính lại giữ nguyên, không trừ trùng.
7. Hủy qua nút Huỷ đơn/lý doQA09:40. Bảng phép sau tải lại: used0, thực3, ứng2, khả dụng5. Không sửa ledger bằng API/DB.

## Khấu trừ theo lý do — ĐẠT

1. Tắt ứng; bật chỉ quy tắc: nghỉ đủ1ngày với lý do Nghỉ không lương sẽ trừ0,5phép. ChỉQA_...345, từ12/2026.
2. Tạo hộ **NP-2026-000052**, id `3fc8cbcf-57f1-462a-8a08-085722f8e2e4`: Nghỉ không lương03/12/2026,1ngày theo lịch ca, mô tảQA-AT35-0712-DEDUCTION. Chờ duyệt, bảng phép vẫn3/used0.
3. Admin QA duyệt09:42, lịch sử kết thúc. **Worker tự cập nhật**: annual3, used0,5, còn2,5; chưa bấm Tính lại trước quan sát này.
4. Bấm Tính lại hai lần: vẫn2,5/used0,5, không lặp khoản trừ.
5. Hủy đơn qua UI; chờ worker rồi tải lại: **trở về3, used0**, không gọi API/DB để hoàn tác.
6. Xóa tab chính sách QA và CẬP NHẬT; server log xác nhận gửi policies[] với revision đầu vào 11. Không còn chính sách thử đã lưu. Ba đơnQA50/51/52 đều đã hủy, audit/lịch sử giữ lại.

## LV-27 — Lỗi gửi lại nháp tạo hộ

Ca đầu LƯU NHÁP tạo **NP-2026-000050**, id `780cee1e-7f09-428c-985f-fe78e5888a23`, đúngQA_...345/4ngày. Chi tiết của người tạo hộ chỉ có Huỷ đơn; không Gửi duyệt/Sửa. Nháp không nằm hộp All vì All chỉ liệt kê đơn đã gửi. Đã hủyQA50 qua UI rồi mới chạy ca51Gửi trực tiếp.

Nguyên nhân: quyền canSubmit chỉ dành người đứng tên, UI không dùng API submitOnBehalf hiện hữu. Bản sửa bổ sung canSubmitOnBehalf khi là nháp loại hỗ trợ, người đọc có hồ sơ, khác người đứng tên, còn quyền manage trong phạm vi và audit create đúng người này. UI dùng lại nút Gửi duyệt, gọi API gửi hộ đã có; API kiểm lại phạm vi/người tạo/trạng thái. Không mở quyền sửa hoặc làm lộ nháp vào hộp All.

- Code4tệp: requests.service.ts, requests.service.spec.ts, request-format.ts, request-detail-board.tsx. Áp root bằng patch chọn lọc giữ phần khác biệt request workspace/payload của root.
- GitNexus impact trước sửa: RequestsService CRITICAL/7direct/187process; RequestDetailBoard CRITICAL/11process, đã cảnh báo; typeRequestDetail cũng impact. Log `.logs/at35-lv27-impact-*`.
- **121test/8suite** requests.service+leave và API/web typecheck đạt. Test gồm đúng người tạo, người khác, ngoài phạm vi, đã gửi, owner vẫn gửi bình thường và API gửi hộ giữ guard.
- Lint4tệp, web production webpack build và audit features strict đã đạt. GitNexus refresh và detect staged cuối: 9 tệp/19 symbol/8 process mức HIGH, đúng 4 tệp code và 5 tệp báo cáo/backlog. Compare main trả CRITICAL trên 711 tệp của toàn lịch sử nhánh và danh sách bị cắt; không coi đây là phạm vi commit này. Safari đã kiểm tra đạt ca lưu nháp → Gửi duyệt → Chờ duyệt → hủy, chi tiết bên dưới. Detect cuối đã kiểm tra đúng phạm vi trước commit; không mở rộng 4 tệp code.

## Safari kiểm thử lại và dọn QA — ĐẠT

Công cụ Safari đã hoạt động lại sau yêu cầu “thử lại đi”. Phiên local hết hạn; đăng nhập Admin bằng thông tin đã lưu trong Safari, không đọc hoặc thay mật khẩu.

- Tạo hộ đúng QA_CALC_1796197257345, Nghỉ không lương 02/12/2026, 1 ngày. Mô tả `QA-LV27-0712-DRAFT`.
- LƯU NHÁP lúc 10:59 tạo **NP-2026-000053**, id `2e62b90b-132b-43ae-b41b-cc6d2e46e413`. Chi tiết hiện **Nháp** và nút **Gửi duyệt** cho người tạo hộ.
- Bấm Gửi duyệt: chuyển **Chờ duyệt**, lịch sử ghi “đã gửi đơn 10:59 07/12/2026”; xuất hiện các thao tác duyệt theo quyền hiện hữu. Giữ đúng hồ sơ chủ đơn và ngày 02/12.
- Huỷ đơn với lý do QA: chi tiết **Đã huỷ**, lịch sử tạo/gửi/hủy cùng lúc 10:59. Không duyệt đơn này; hai ca duyệt thật đã hoàn thành ở NP51/52 phía trên.
- Thanh lý hợp đồng giả QA-AT35-0712 qua UI, tải lại xác nhận Đã thanh lý/ngày 07/12 và ghi chú QA. Nhân sự vẫn thuộc danh sách Đang làm việc (8), Nghỉ việc (0).
- Nhân sự → sửa đúng QA_CALC_1796198597554 → Tài khoản đăng nhập → Chưa liên kết → Lưu. Dòng QA2 không còn admin@helios.vn, hiện “—”. Giữ nguyên nhóm quyền Admin.
- Mở lại Ngày nghỉ, lọc QA_CALC_1796197257345: **tổng tồn 3, tổng phép 3, sử dụng 0, tồn cuối 3, phép ứng 0**. Không còn policy QA đã lưu; bốn đơn QA50/51/52/53 đều đã hủy. Giữ lịch sử/audit và hợp đồng đã thanh lý để đối chiếu.

Không còn bước đăng nhập, kiểm thử nháp hoặc dọn QA đang chờ. Nghiệm thu này thực hiện bằng Admin tạo hộ; không khẳng định là phiên đăng nhập nhân viên riêng.

AT35 còn giới hạn tương đương kết quả Trial với priority nhiều tab/nhận diện long-unpaid/mốc thâm niên như báo cáo06/12; không suy ra100% từ UI. Hai luồng ứng/khấu trừ không còn là hạng mục chưa nghiệm thu.
