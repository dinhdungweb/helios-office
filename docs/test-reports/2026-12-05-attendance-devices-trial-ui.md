# AT-32 — Máy chấm công theo Trial trực tiếp (05/12/2026)

## Phạm vi và trạng thái

Worktree `helios-office-lv-ui`, nhánh `fix/AT-19-trial-attendance-devices`, nền `a0cf989`. Đã áp riêng source vào root đang chạy localhost:3000/API4000; không reset hoặc chép đè phần payroll/DTO đơn từ. Chưa push/deploy VPS trong lượt này. AT-32 giữ `partial` vì còn bộ lọc nâng cao VÀ/HOẶC/lưu lối tắt và một số hành vi Trial chưa quan sát được; AT-33 kết nối hãng ngoài ZK/Ronald Jack còn `todo`.

## Bản mẫu đã xem trực tiếp

Safari Admin tại `https://trial.1office.vn/apps/timekeep-attendance-machine`: danh sách8máy, Tất cả/Hanet/Loại khác, cột từng tab, chọn dòng và thanh Xóa/Export, menu chuột phải Đẩy lại/Sửa/Xóa/Chi tiết, sort/columns, bộ lọc. Form thêm riêng `/add`, đổi loại Hanet sang ZK trên bản nháp rồi hủy; sửa ZK bằng modal và hủy. Form550px, trường48px, modal582px, footer CẬP NHẬT/HỦY BỎ. Đã xem cả 13 loại hãng và 3 lựa chọn Checkin/checkout, Chỉ checkin, Chỉ checkout. Không lưu, xóa, nhập, xuất, đẩy lại hoặc sửa dữ liệu Trial/SRG.

Plus và Import trên Trial không phản hồi sau AX/coordinate; chưa xác minh menu tạo qua plus hay wizard Import/Export của Trial. Chi tiết submenu chưa mở được. Helios dùng menu tạo nhanh chung, wizard Excel chung và hộp chi tiết dữ liệu thật; không tuyên bố các phần này khớp từng pixel.

## Đã thực hiện

- Danh sách ba tab, thanh công cụ và khoảng nền16px, cột/counter/creator, menu chuột phải và nút ba chấm, chọn dòng, sắp xếp, lưu cột, tìm từ khóa/trạng thái. Hanet có cột Tình trạng nhưng ghi rõ chưa kết nối Cloud, không giả trạng thái đồng bộ.
- Thêm là trang riêng; sửa là modal, chung Select/DatePicker/Switch. Lưu loại máy, tên/mã địa điểm, IP/domain, ngày bắt đầu tải, chiều chấm, người tạo; giữ tên hiển thị/nơi làm việc/ghi chú trong Thông tin khác. Mã máy cố định khi sửa.
- Migration additive `20261205113000_attendance_device_settings` thêm7cột, đã áp riêng DB dev5433; không chạy các migration payroll đang dở. Prisma root sinh từ schema root; client worktree riêng `.logs/at16-prisma/client`.
- Guard `attendance.device.manage` cho quản lý/detail/reprocess và handler Excel API+worker; replay giới hạn366ngày, theo scope nhân sự/múi giờ, dùng queue tính công hiện có và giữ kỳ chốt. Audit cho các mutation/import/replay.
- Import/Export Excel thật qua registry và worker; preview validate từng dòng, commit revalidate, transaction/audit, upsert mã máy; import mặc định tạm dừng. Preview hiển thị nhãn loại/trạng thái/chiều thay mã nội bộ. Import ghi tên người tạo từ account.
- Sync giữ hợp đồng cũ, từ chối máy tắt, không mất mã địa điểm khi agent không gửi store_code, bỏ log trước ngày tải và chiều không được phép; giữ direction cả khi log lỗi được gán lại.
- Log và lỗi vẫn dùng API/quyền/scope cũ, thay lịch native bằng DatePicker chung, chỉnh vị trí popup và khoảng cách. Màn nhỏ có tìm kiếm riêng, form xếp dọc và footer trên thanh điều hướng.

## Kiểm thử Safari localhost Admin

| Luồng | Kết quả thực tế |
|---|---|
| + → Máy chấm công | Mở trang thêm riêng; khi dev Fast Refresh tải lại đã mở lại bằng URL để nghiệm thu |
| Thêm máy | Lưu `QA-AT32-0512`, ZK, địa điểm QA, IP127.0.0.1, ngày05/12, chỉ checkin, tạm dừng; về danh sách1máy |
| Sửa | Mở modal, dữ liệu giữ đúng; mã máy disabled; đổi IP127.0.0.2 và bật Hoạt động, lưu thành công |
| Chuột phải | Menu đúng máy; Tạm dừng thành công; máy QA cuối cùng inactive |
| Đẩy lại | Khoảng05/12 chỉ máy QA: trả0log/0nhân sự, không tạo job tính toàn bộ; audit có record |
| Tab/tìm/cột/sort | Hanet0/Loại khác1, tìmQA-AT32 đúng1; thêm cột log/người=0/0, tải lại còn; trả mặc định; sort URL `sort=created&order=desc` |
| Chi tiết | Metadata/người tạo/Admin/số log/số người/đường sang log và lỗi đúng mã máy |
| Export | Safari tải `may-cham-cong.xlsx`, đọc file xác nhận1dòng QA-AT32-0512/10cột đúng |
| Import | Sau xác nhận tải tệp QA: `/tmp/QA-AT32-devices.xlsx` → preview1hợp lệ → NHẬP1DÒNG → 1tạo mới/0cập nhật, danh sách2máy; máy QA-AT32-IMPORT inactive/127.0.0.3/both |
| Log/lỗi | Mở được cả hai, lọc máy QA, trạng thái rỗng đúng; lịch chung mở đúng sát ô sau chỉnh CSS |
| Responsive | Desktop1817px và zoom300%≈605CSSpx: tìm riêng/form xếp dọc/footer trên bottom nav; đã trả100% |

Không xóa máy qua UI, không gán lỗi thật, không đẩy log người thật, không đổi mã23 hoặc dữ liệu production. Giữ2máy QA và tệp import để xem lại. Hai thay đổi nhỏ sau ca import (nhãn preview và tên người tạo import) đã qua typecheck/test/build; chưa chạy lại import Safari cho hai thay đổi này.

## Kiểm tra tự động

- 201test/20suite attendance đạt; sau bổ sung tên người tạo import, 6test transfer/settings chạy lại đạt.
- API typecheck worktree/client riêng và root đạt; web webpack production build đạt (xem log cuối).
- Lint phần sửa không lỗi; 4warning hook có sẵn trong quick-create, không thêm hook mới tại đó. Feature audit strict đạt; diff check đạt.
- API chưa đăng nhập GET devices và POST replay đều401. DB đọc lại đúng máyQA/metadata, audit create/enable/disable/reprocess đầy đủ. Không dùng DB/API để thay cho ca tạo/sửa/import qua trình duyệt.
- GitNexus CLI impact upstream trước sửa: DevicesService CRITICAL4caller, AttendanceService CRITICAL3caller, LogsService CRITICAL4caller; controller LOW, UI có symbol UNKNOWN nên soát caller/diff thủ công. Đã cảnh báo trước sửa. FTS unavailable nên query rỗng, fallback rg. Registry handler DI không có edge không có nghĩa là không được dùng; đã kiểm bằng export/import worker thật. Detect all/staged/compare main thực hiện trước commit; compare main gồm thay đổi từ các nhánh cha, không dùng để kết luận tất cả là thay đổi lượt này.

## Còn khác / chưa nghiệm thu

- Bộ lọc hiện chỉ từ khóa/trạng thái, chưa có builder VÀ/HOẶC16trường/lưu lối tắt của Trial.
- Hanet Cloud/On-premise và hãng ngoài ZK/Ronald Jack chưa có adapter đọc máy thật. Không thu thập ID bảo mật/token trên form chưa có adapter. Hanet là danh mục nhận log API; UI nói rõ chưa kết nối. Ghi ở AT-33.
- Đẩy lại là tính lại log đã nhận, không ra lệnh tới máy LAN hay tải dữ liệu hãng. Log chưa gửi phải đẩy từ `helios-cham-cong`. Chưa test phần cứng thật hoặc replay có log qua Safari lượt này; unit giữ scope/queue/kỳ chốt hiện có.
- Import/Export dùng wizard chung Helios vì Trial không mở được; không khẳng định giống wizard Trial. Bulk xóa chưa bấm, xóa có guard dữ liệu và unit test. Lọc trạng thái đã mở, chưa nghiệm thu đầy đủ thao tác chọn qua Safari.
