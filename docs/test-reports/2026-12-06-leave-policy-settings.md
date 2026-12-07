# AT-35 — Cài đặt chính sách nghỉ phép

Trạng thái 07/12/2026: **đã nghiệm thu luồng lưu và tính lại trên Safari localhost**. Nhánh `feat/AT-35-leave-policies`, nền `fe7b09b`. Source áp chọn lọc vào root localhost3000/API4000. Chưa push/deploy AT-35; VPS vẫn AT31 `27368c9`.

## Mẫu trực tiếp

Trial Admin: Ngày nghỉ → Cài đặt → Nghỉ phép. Đã xem thời gian, đối tượng, điều kiện hợp đồng, thông tin chung, thâm niên và cài đặt khác; bật các nhóm để xem trường ẩn thưởng, ứng, thai sản, không lương dài hạn, khấu trừ theo đơn. Không bấm CẬP NHẬT, reload bỏ mọi thay đổi form.

Đã đọc các mốc hợp đồng/ngày vào/chính thức, tăng từ thử việc hay sau hợp đồng, ngày thêm phép, xử lý tháng trước, hạn lũy kế 1–36 tháng/tùy chỉnh/1–3 tháng chu kỳ và 5 kiểu ứng. Ngày07/12 xem thêm: liên tục gồm “Tính theo thời gian làm việc” và “Tính theo tháng phát sinh phép”; tái tuyển gồm tính lại từ ngày quay lại, từ lần vào đầu tiên và từ lần vào đầu tiên trừ thời gian nghỉ việc. Nhãn và engine thưởng đã sửa theo tháng có khoản phép được cấp, không đòi có bản ghi chấm công hoặc loại mọi tháng có nghỉ không lương.

## Thực hiện

- API GET/PUT `/leave-policy`, GET `/leave-policy/options`, JWT + permission.leave.manage + phạm vi công ty; kiểm tra DTO/schema/IDs/dải giá trị, revision chống ghi đè, audit before/after.
- UI `/user/attendance/settings/leave`: thẻ1000px, nhóm và tab theo mẫu, thêm/xóa tab, common selects/multi-select/switch/date/month, trường điều kiện, CẬP NHẬT/HỦY BỎ; nút Cài đặt từ bảng phép. Chỉ trang Nghỉ phép dùng sidebar/title riêng. FormMonthPicker thêm required tùy chọn, mặc định true cho nơi cũ.
- Sửa chu kỳ bị cắt12/Cùng năm; menu nổi và footer theo viewport; màn nhỏ tiêu đề/menu/avatar cùng hàng.
- `LeavePolicySettings` lưu cấu hình/revision; `LeavePolicyState` lưu khoản tự động/tồn cuối theo năm. Migration `20261206003000_leave_policy_settings` áp riêng DB dev5433, client root sinh từ schema root giữ payroll.
- Engine đọc hợp đồng, mốc hiệu lực/đối tượng, công và đơn duyệt; ngày cộng/chốt đầu vào-ra/thưởng/chu kỳ qua năm/hạn và cap lũy kế/âm/thâm niên-tái tuyển/ứng/khấu trừ theo lý do.
- Reconcile khoản tự động theo ngày/nhóm, khóa nhân sự/năm, transaction; A→B→A không cộng trùng, giữ manual/used/pending. Khấu trừ vào used, hạn từng lô không ăn khoản mới chuyển. Worker60s chống chạy chồng, nhận thay đổi revision/ngày/đơn/công/hồ sơ/hợp đồng/quỹ/danh mục; menu Tính lại dùng cùng engine. Preview/đơn đọc thêm giới hạn ứng, giữ reservation; thôi việc có thể khóa ứng tự động.

## Safari localhost07/12 — đã thực hiện

Chỉ hồ sơ giả `QA_CALC_1796197257345` (d159b95f-5ed4-49b3-a4bd-b869e24d20b5), vào01/10/2026, không hợp đồng, quỹ ban đầu3; không dùng API/DB thay thao tác người dùng.

1. Ngày nghỉ → Cài đặt; chọn đúng1QA qua Người dùng áp dụng, từ12/2026, đến tháng để trống, annual24, ngày cộng Đầu tháng. Lưu thành công; reload giữ đối tượng và giá trị24/tháng12/tháng cuối trống.
2. Bảng phép lọc đúng QA: worker tự đổi3→4. Chuột phải Tính toán lại phép năm hai lần vẫn4.
3. Đổi ngày cộng15 và lưu; tính lại ở07/12 trả2. Đổi lại Đầu tháng, lưu và tính lại trả4, không cộng trùng.
4. Xóa tabQA qua UI, CẬP NHẬT, trở lại bảng phép và Tính lại: **trả3**. Giữ audit/state đối chiếu; không xóa vĩnh viễn dữ liệu. Cấu hình đã lưu không còn policyQA; tab mặc định hiện khi mở lại chỉ là form chưa lưu.
5. Mở thưởng/ứng/thai sản/không lương dài hạn/khấu trừ; xem các trường hiện đúng. Thêm/xóa tab2; rời trang bỏ thay đổi chưa lưu. Desktop và Safari zoom300%≈605CSSpx: chu kỳ đủ1/12/Cùng năm, menu di động mở/đóng đúng và link về bảng phép, footer hiển thị. Đã trả zoom100% và reload.
6. Cài đặt Chấm công cũ vẫn tải dữ liệu. Bảng công quản trị tải8hồ sơ, lịch tháng chung mở12tháng/chọn12 hiện tại; không sửa/chốt/tính lại công.

7. Thử thêm policy chỉQA/annual12/từ12/2026, thưởng1 sau3tháng và “Tính theo tháng phát sinh phép”: lưu qua UI, Tính lại được4 (3phép cơ bản+1thưởng). Gỡ policy và tính lại, số dư lại3.

Không sửa Trial/SRG, hồ sơ23 hoặc production. **Cập nhật07/12:** đã thử gửi/duyệt/giữ/hoàn tác ứng và khấu trừ với hợp đồngQA qua Safari, xem [E2E07/12](2026-12-07-leave-policy-e2e.md).

## Kiểm tra kỹ thuật

- 93test/7suite modules/leave đạt: phạm vi/hiệu lực/hợp đồng/ngày cộng/số lẻ/lũy kế/âm/chu kỳ7–6/thai sản/thôi việc/thâm niên/tái tuyển/thưởng/ứng/khấu trừ/report/A→B→A/giữ manual-used-pending/worker cache-exclusion. Test mới phân biệt tháng phát sinh phép với dữ liệu chấm công và ngưỡng nghỉ không lương.
- API isolated typecheck, web typecheck, production webpack build, lint thay đổi và audit features strict. Log kiểm tra07/12 `.logs/at35-*-0712.*`.
- GitNexus impact trước sửa: CRITICAL cho balance/handler/report/engine/common nav/month picker, LOW cho LeavePolicyBoard (1caller/1process). Đã báo rủi ro; detect staged đã chạy sau refresh index:34tệp/39symbol, không có tệp symbol ngoài phạm vi stage; mứccritical/1109flow do graph dùng chung và tên helper round. Comparemain710tệp/1111symbol là toàn bộ lịch sử nhánh, listing bịcapped; không dùng kết quả đó để khẳng định chỉ AT35 thay đổi. JSON staged đầy đủ tại `.logs/at35-detect-full-staged-0712.json`.

## Giới hạn đối chiếu

Ưu tiên tab sau cùng khi đồng thời khớp, AND giữa các chiều; không lương dài hạn≥30ngày lịch; mốc thâm niên tương đối và lặp khoảng cuối là quy tắc hiện thực, chưa xác minh kết quả submit trên Trial. Không khẳng định tương đương100% nghiệp vụ chỉ từ quan sát UI. AT-35 giữ `partial` cho đối chiếu kết quả các quy tắc Trial này. E2E ứng/khấu trừ qua đơn có hợp đồng đã đạt ngày 07/12; bản sửa gửi nháp tạo hộ cũng đã thử Safari và dọn QA hoàn tất, xem báo cáo E2E liên kết phía trên.

Không còn chờ đăng nhập, upload hay xác nhận tài khoản. Không tạo thêm source/build trên VPS trong phiên này.
