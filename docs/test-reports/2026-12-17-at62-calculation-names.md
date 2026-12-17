# AT-62 · File tính công dùng tên trong công thức · 17/12/2026

## Đối chiếu

So sánh file tính công của 1Office và của Helios do người dùng tải về, gộp trong một bảng tính. Không chép dữ liệu cá nhân hoặc công thức phạt của đơn vị vào mã nguồn.

- 1Office ghi trường của dòng hiện tại bằng tên, ví dụ `DATES!CAL_WORKDAY - DATES!CAL_WORKDAY_LATE`. Công thức được lưu dạng thường, không phải công thức mảng, nên bảng tính tự lấy ô cùng dòng. Cả 3.154 ô công thức của MONTH, DATES, SHIFTS không có ô lỗi khi mở bằng Google Sheets.
- Helios trước đây ghi địa chỉ ô, ví dụ `BC2-CI2`.

## Thay đổi

Trường cùng sheet ghi là `SHEET!TÊN`. Riêng trường đứng trực tiếp ở đối số nhận vùng thì giữ địa chỉ ô: `MAX(WORKHOUR,5)` nếu dùng tên sẽ lấy giá trị lớn nhất của cả tháng. Trường nằm cạnh phép toán hoặc phép so sánh vẫn dùng tên, như `AND(DATES!WORKHOUR>6,...)`.

## Kiểm tra

- Xuất dữ liệu giả lập của tháng 12 với 14 cột tùy chỉnh, 3.151 ô công thức. Xóa kết quả lưu sẵn rồi tính lại bằng LibreOffice. Kết quả bản mới trùng bản cũ ở mọi ô, không có ô lỗi.
- Ô công thức còn địa chỉ ô giảm từ 3.060 xuống 170, đều thuộc 5 cột thử cố ý dùng MAX, SUM, COUNTIF. Cột hệ thống không còn địa chỉ ô.
- 224 ô lệch với kết quả lưu sẵn ở chữ số thập phân thứ tư, giống hệt trước thay đổi, do file làm tròn giờ đầu vào.
- 2.013 kiểm thử API và kiểm tra kiểu dữ liệu đạt.
- Chưa mở file mới bằng Microsoft Excel hoặc Google Sheets. GitNexus không chạy được vì máy thiếu openssl@3, phạm vi ảnh hưởng kiểm bằng tìm kiếm mã: chỉ có `calculationFile` gọi bộ xuất này.

## Còn lại

AT-63 đến AT-67 trong `docs/backlog.yaml`.
