# AT-26/36 — Luồng Danh sách nhân sự dưới bộ lọc

## Khảo sát trực tiếp Safari Trial 10/12

- Mở form mới độc lập, chọn List: hai điều kiện Phòng ban/Vị trí mặc định chưa nhập. Không có count hay CTA thêm hàng loạt; một dòng trống, dấu cộng ở cuối.
- Chọn phòng HR có người: popover chọn nhiều dạng chip, sau đổi điều kiện thấy trạng thái Đang tải danh sách, rồi Tìm thấy 7 nhân sự, tự đổ 7 dòng; không phải bấm thêm người. Bỏ một dòng: count tìm thấy vẫn 7, thực tế còn 6. Xóa chip cuối: quay về dòng trống. Mỗi dòng có mã, nhân sự, phòng ban, vị trí, chức danh và xóa; danh sách giới hạn bề rộng thay vì bảng dữ liệu có đường kẻ toàn trang. Có tìm người trong dòng và nút cộng. Không lưu dữ liệu Trial.

## Helios

- `rosterFilterResult` và `replaceRosterOnFilter` phân biệt điều kiện chưa nhập / thực sự thay đổi / khoảng ngày chưa đủ. Không lọc trống ra toàn công ty. Khi điều kiện hoàn chỉnh đổi, dùng people đã scope và thay roster nháp; count số kết quả, cho xóa/thêm thủ công tới lúc đổi điều kiện tiếp theo. Xóa lọc cuối khi đã áp dụng trả 1 dòng trống; mở lại mẫu list vẫn giữ ID đã lưu. Nhóm AND/OR không đổi.
- Danh sách dùng editable row editor bề rộng tối đa 1290px, cuộn ngang khi hẹp; 5 trường cao 48px, cột header nhỏ, metadata readonly, nút +, xóa dòng. Tìm người bằng tên/mã, tránh trùng ID và không giới hạn chọn thủ công vào kết quả lọc. Bộ chọn filter dùng chip/search, click trực tiếp, Escape/ngoài đóng; toán tử inline gọn hơn, không có CTA thêm theo lọc. Không thay API, DB hay quyền. Cùng component điều kiện dùng ở Đối tượng động, vẫn giữ bộ lọc trước gồm 18 nguồn thật, không tuyên bố đủ 126 custom/HR.

## Safari QA3160

- Form mới mặc định 1 dòng trống, không nút Thêm N/không đếm tất cả. Chọn HCNS -> count1 tự sinh HL-002. Xóa dòng -> count1 và một dòng trống. Tìm HL-003 ngoài filter -> tự điền metadata, + thêm dòng, bỏ chip cuối -> về một dòng trống. Chọn HCNS và QA PY-08 -> count4 tự nạp 4 dòng, xem zoom 125% và 100%.
- Bỏ HL-003 -> count4 nhưng còn 3 dòng; đặt tên QA AT26 roster tự nạp 1012 và Cập nhật. Báo cáo tháng12 đúng 3 người; mở Sửa giữ 3 dòng, bộ lọc nháp rỗng. DB QA clone, không ghi production.
- UI policy 39/39, typecheck web, target lint, audit strict, production webpack. GitNexus trước sửa 4 symbol LOW, scoped worktree; detect staged HIGH (10 files, 15 symbols, 11 flows, báo overlap với AttendanceTemplateBoard). Đã kiểm diff -U0: chỉ import + TemplateRoster, không sửa save/cancel/href/session/auth; full build và Safari lưu/mở lại thành công.

## Còn khác biệt

Trial phòng ban hiển thị đường dẫn cây tổ chức và các phạm vi đặc biệt (Công ty con, Phòng ban chi nhánh, cấp 1/2); Helios hiện dùng danh mục phòng ban thực theo scoped options, chưa ánh xạ các phạm vi đặc biệt/đường dẫn. Không giả lập các lựa chọn đó trên danh sách đã lọc. Các nguồn hồ sơ còn thiếu ghi ở AT-26 và báo cáo filter catalog ngày 10/12.
