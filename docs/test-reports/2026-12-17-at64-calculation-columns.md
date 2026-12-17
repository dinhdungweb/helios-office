# AT-64 · Thứ tự cột, cột thiếu và mã địa điểm trong file tính công

Ngày 17/12/2026. Đối chiếu file tính công gốc của 1Office, từ điển Từ khóa và Cài đặt, Chấm công GPS/Wifi trên Trial. Trên Trial chỉ xem, không lưu gì.

## Trên 1Office

- Cột địa điểm đặt theo Mã địa điểm, ví dụ `GPS_VPHCM`. Mã là trường bắt buộc khi tạo địa điểm GPS.
- MONTH: phần cố định, lương theo danh mục, phụ cấp theo tên kèm ngày tính, loại nghỉ theo tên, rồi PERSONNEL_LEVEL, TOTAL_SATURDAY, MONTH, YEAR, DEPART_DEEP0 đến 6, WORK_PLACE_ID, cuối cùng là cột riêng của mẫu.
- DATES và SHIFTS: phần cố định, loại nghỉ, cột riêng của mẫu. Từ điển DATES xếp địa điểm ngay sau loại nghỉ.
- MONTH, YEAR, WORK_PLACE_ID chỉ có trong file, không có trong từ điển từ khóa.

## Đã làm

- File xuất theo đúng thứ tự trên. Cột chỉ Helios có nằm sau cột của mẫu.
- Thêm MONTH, YEAR, WORK_PLACE_ID có giá trị thật.
- Địa điểm có Mã địa điểm, hiện ở cột đầu danh sách và bắt buộc trong form. Địa điểm cũ nhận mã DD01, DD02... theo số thứ tự, có thể đổi.
- Từ khóa là `GPS_` và mã viết hoa, bỏ dấu, ký tự khác chữ và số thành `_`. Hai địa điểm không được trùng từ khóa.
- Công thức cũ dùng `GPS_<uuid>` vẫn chạy và cho cùng kết quả. Trong file, công thức đó trỏ tới cột mã mới.
- Không đổi mã hoặc xóa địa điểm khi công thức của một mẫu đang dùng mã đó.
- File điền số lượt chấm cho mọi địa điểm đang dùng, chỉ khi người xuất có quyền xem lương toàn công ty, cùng quyền với công thức địa điểm trước đây.

Migration `20261217190000_at64_location_code` chỉ thêm hai cột, đạt bộ kiểm tra migration khi phát hành.

## Kiểm tra trên QA local

| Nội dung | Kết quả |
|---|---|
| Thứ tự cột chung với file 1Office, 8 sheet | Trùng khớp |
| Tính lại 11 file bằng LibreOffice, 29.967 công thức | 0 lỗi, 18 ô lệch đã biết từ AT-63 ở hai ngày công tác cũ |
| Mẫu có 3 lượt chấm, công thức theo mã mới và theo uuid | Đều ra 3, tính lại 2.744 công thức không lệch |
| Từ khóa địa điểm không tồn tại, cột riêng trùng tên địa điểm | Bị chặn khi lưu mẫu |
| Đổi mã, xóa địa điểm đang dùng trong công thức | Bị chặn, nêu tên mẫu |
| Form và danh sách địa điểm trên Chrome, 390px | Đạt |

Jest 2056/2056, e2e 119/119.

## Khác mẫu hoặc chưa xác minh

- Cột lương, phụ cấp, loại nghỉ phụ thuộc danh mục của từng đơn vị nên số cột không bằng nhau.
- WORK_PLACE_ID là mã nội bộ của Helios, không phải số như 1Office.
- Chưa kiểm tra trên production.
- Nhãn cột thuộc AT-65.
