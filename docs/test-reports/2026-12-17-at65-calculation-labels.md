# AT-65 · Nhãn cột theo chữ của 1Office

Ngày 17/12/2026. Đối chiếu file tính công gốc của 1Office, từ điển Từ khóa và form Thêm mới bảng chấm công trên Trial. Trên Trial chỉ xem, không lưu gì.

## Trên 1Office

- Nhãn trong file trùng từ điển Từ khóa, trừ 7 cột: bốn cột phút và giây đi muộn, về sớm ở DATES (file bỏ chữ "Số") và DATE, TIME, TYPE ở CHECKINOUTS (file ghi Ngày chốt, Giờ chốt, Nguồn).
- Ô chọn Tên cột/ô của form dùng chữ và thứ tự của từ điển.

## Đã làm

- File xuất ra dùng nhãn của file 1Office trên cả 8 sheet. Cột riêng của mẫu giữ tên người tạo đặt.
- Ô chọn Tên cột/ô và trang chi tiết mẫu dùng cùng chữ, cùng thứ tự với từ điển của từng bảng. Mẫu cũ hiện tên mới mà không cần lưu lại. Tiêu đề cột trên bảng công của mẫu cũ không đổi.
- Không đổi schema, từ khóa, công thức hay số công.

## Năm cột 1Office đặt tên lệch nghĩa

Ban đầu Helios giữ tên đúng. Theo yêu cầu người dùng ngày 17/12, đã đổi về y nguyên chữ của 1Office trong file, từ điển Từ khóa và form. Cột mô tả ở từ điển vẫn ghi đúng ý nghĩa.

| Cột | Nhãn đang dùng (1Office) | Giá trị thực của cột |
|---|---|---|
| MONTH CONTRACT_DATE_FINISH | Ngày bắt đầu hợp đồng | Ngày hết hạn hợp đồng |
| DATES LEAVE_NOREASON | Số ngày nghỉ phép | Số ngày nghỉ không lý do |
| DATES LEAVE_WORKHOUR | Số ngày nghỉ phép | Số giờ được tính công của đơn xin nghỉ |
| OVERTIMES WORKMINUTE | Số giờ làm thêm thực tế | Số phút làm thêm thực tế |
| MONTH TOTAL_SATURDAY | TOTAL_SATURDAY | Tổng số ngày thứ bảy |

TOTAL_SATURDAY không có trong từ điển của Trial nên chỉ đổi trong file.

Tên loại nghỉ lấy từ danh mục của đơn vị nên có thể khác.

## Kiểm tra

- So nhãn file xuất từ QA với file 1Office: ngoài tên loại nghỉ, các cột chung đều trùng.
- Tính lại 11 file bằng LibreOffice, 29.967 công thức, 0 lỗi, vẫn 18 ô lệch đã biết từ AT-63.
- Chrome QA: danh sách Tên cột/ô ở bảng Ca và Ngày đúng chữ, đúng thứ tự.
- Jest 2057, e2e 119, kiểm thử giao diện đạt.

## Chưa làm

- Trial cho đặt công thức cho Ngày, Giờ, Phút và Phụ phí công tác ở bảng Ngày. Helios chưa cho, nằm ngoài phạm vi nhãn cột.
- Chưa kiểm tra trên production.
