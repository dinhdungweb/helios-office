# AT-35 / AT-31 — Sửa chọn nhiều bằng chuột

Ngày 07/12/2026. Nhánh `fix/AT-35-policy-multiselect`, nền `1092416` (production code trước sửa `a32d9d4`).

## Lỗi tái hiện trên production

Safari Admin tại `/user/attendance/settings/leave`: mở Phòng ban áp dụng, ô tìm kiếm được focus. **Bấm chuột vào chữ Back Office** làm menu đóng mà không có chip, không đánh dấu checkbox. Đây là lỗi thật, độc lập với danh mục Cấp bậc rỗng.

Kiểm tra trước đó dùng thao tác truy cập trực tiếp phần tử checkbox, có thể kích hoạt checkbox mà không đi qua chuỗi blur của con trỏ. Vì vậy kết luận trước “các ô chọn được” chưa đủ để nghiệm thu thao tác chuột. Báo cáo này thay thế kết luận đó cho các ô chọn nhiều.

Đã mở đúng màn Nghỉ phép Trial Admin và xem danh mục đối tượng/cấp bậc, không ghi dữ liệu Trial. Bố cục không thay đổi trong bản sửa.

## Nguyên nhân và thay đổi

`AssignmentMultiSelect` đóng menu ở `onBlur` khi `relatedTarget` nằm ngoài root. Bấm label/ô vuông làm ô search mất focus với relatedTarget null trước khi label kích hoạt checkbox; menu bị tháo khỏi DOM trước sự kiện chọn.

Thay bằng theo dõi `focusin` để đóng khi focus thực sự chuyển ra ngoài, giữ pointerdown bên ngoài. Escape xử lý ở document capture khi menu đang mở, trả focus về trigger; đây là trường hợp Safari sau bấm label có thể đặt focus ở body nên onKeyDown của root không nhận được phím. Cleanup đầy đủ listener khi đóng/unmount.

Chỉ sửa `apps/web/components/hcns/assignment-multi-select.tsx`, áp cùng patch root và worktree. Không đổi API, scope, dữ liệu, bố cục, danh mục hay logic chọn ca đặc biệt.

GitNexus trước sửa: 3 nơi gọi trực tiếp (LeavePolicyBoard.multi, AssignmentConditions, ShiftAssignmentForm.shiftPicker), 4 luồng ảnh hưởng, **HIGH**; đã cảnh báo người dùng. Logs `.logs/at35-selection-context.json`, `.logs/at35-selection-impact.json`.

## Safari localhost — đã kiểm tra

Toàn bộ chọn bên dưới bấm bằng tọa độ chuột từ ảnh giao diện, dùng AX chỉ đọc trạng thái sau thao tác và tìm/mở control khi cần. Không dùng API/DB thay kiểm thử UI.

- Phòng ban: bấm chữ Back Office tạo chip, menu giữ mở; bấm ô vuông Ban Giám Đốc chọn thêm mục thứ hai.
- Vị trí: bấm chữ HR Executive, checkbox1/chip xuất hiện; XONG đóng và giữ chip.
- Chức vụ: bấm chữ Nhan vien tạo chip; bấm ngoài đóng đúng.
- Người dùng: bấm QA Kích hoạt tài khoản (QA_AU05_1796379999745) tạo chip; Escape đóng và focus trigger.
- Loại hợp đồng tính phép: bấm Hợp đồng không xác định thời hạn chọn được; Escape đóng.
- Ứng phép: bật công tắc bằng chuột; danh mục hợp đồng ứng chọn cùng loại bằng chuột, giữ chip; Escape đóng.
- Khấu trừ: bật công tắc bằng chuột; Lý do nghỉ chọn Nghỉ không lương bằng chuột, checkbox1/chip xuất hiện; Escape đóng.
- Tab từ search ra phần bên ngoài đóng menu. Không sửa thiết lập bàn phím Safari/OS.
- Hồi quy Phân ca: lọc phòng ban chọn Phòng HCNS bằng chuột. Ca Thứ3 chọn HC rồi CA2, có hai chip/checkbox; chọn Nghỉ tuần thay cả hai ca, checkboxHC/CA2 về0; Escape đóng và focus trigger.
- Chưa tạo cấp bậc giả để lấp danh mục rỗng. Lựa chọn thử chỉ trong form, không bấm CẬP NHẬT, hủy/rời form sau test; không tạo plan/policy/dữ liệu nghiệp vụ mới.

## Kiểm tra kỹ thuật và trạng thái

ESLint tệp sửa, web webpack build cuối cùng đạt. Typecheck chạy song song build ban đầu gặp TS6053 do Next đang tái tạo `.next/types`; chạy lại sau build hoàn tất đã đạt, không sửa tsconfig hay bỏ kiểm tra. Audit features strict đạt. GitNexus detect trước commit: staged 5 tệp/11 symbol/0 flow, LOW, đúng phạm vi; compare main bao gồm toàn bộ lịch sử nhánh dài, không dùng làm phạm vi riêng hotfix. Không cần migration hoặc restart API/worker cho bản sửa này.


## Triển khai và kiểm tra production — 07/12/2026

- Đã commit/push `75230603941f868337ffa8d29848aff34a4856f8` lên `fix/AT-35-policy-multiselect`. VPS157 cập nhật source hiện hữu bằng fast-forward từ `a32d9d4`, không clone hoặc tạo release source mới.
- Script `/opt/helios-office-test/deploy-at35-pointer-7523060.sh` build web-only, log `at35-pointer-7523060-build.log`; giữ SHA/runtime trước sửa ở `rollback-at35-pointer-7523060`. Không đổi DB/API/worker. Web đã phục vụ lại và thao tác chuột đã khác đúng theo patch. Chưa đọc lại marker hoàn tất hoặc số dung lượng cache sau build, không ghi thời điểm kết thúc suy đoán.
- Safari production Admin, dùng chuột: Phòng ban chọn chữ Back Office và ô vuông Ban Giám Đốc giữ hai chip; Vị trí HR Executive, Chức vụ Nhân viên Fulltime, Người dùng QA First Login Browser (QA-FIRST-0512), Hợp đồng tính phép và Hợp đồng ứng đều chọn Hợp đồng lao động được. Escape đóng menu và trả focus đúng.
- Lý do khấu trừ đã kiểm tra bằng chuột trên localhost cùng component; chưa kiểm tra lại mục này trên production sau hotfix. Người dùng chuyển tab sang đơn từ nên không tiếp tục thao tác trên trang đó.
- Không bấm CẬP NHẬT chính sách; các lựa chọn production chỉ nằm trong form và đã rời trang. Không thay cấu hình đang lưu, tài khoản hoặc dữ liệu nghiệp vụ.
- Kiểm tra sau deploy: `/login` HTTP200; `/api/v1/health` status ok, database/redis/worker up (07/12 lúc 15:52 +07). AT-35 giữ partial cho các kết quả nghiệp vụ Trial đã nêu ở báo cáo chính sách; lỗi chuột chọn nhiều đã sửa và kiểm tra trên web thật.
