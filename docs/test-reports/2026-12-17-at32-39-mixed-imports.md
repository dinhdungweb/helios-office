# Kiểm tra nhập Excel, phân quyền và báo cáo ngày 17/12/2026

## Cách kiểm tra

Chrome HELIOSOFFICIAL, quản trị trên 1Office Trial. Dùng lại bốn file .xlsx thử riêng trên Helios QA, sau đó một file hoàn nguyên. QA chạy Next với dữ liệu thử PGlite và luồng xử lý nhập ở máy cục bộ, giả lập phiên và kho tệp. Kiểm tra phân quyền riêng bằng guard và service. Chỉ đọc [33 trang production](2026-12-17-at32-39-production33.md). Trước phát hành b2852ab đủ 33 trang, đúng URL, không tràn ngang toàn tài liệu, có 10 nút Export. Ba trang không có dòng là lịch sử nhập ca, báo cáo đơn làm thêm và báo cáo làm thêm thực tế. Không ghi nghiệp vụ production.

## Dữ liệu đối chiếu trực tiếp

| Mục | Kết quả |
| --- | --- |
| AT-32 | [Lô 4000](https://trial.1office.vn/apps/timekeep-attendance-machine/import-detail?ID=4000) sai loại QA_INVALID. Cả hai bên 0/1, không tạo thiết bị. Gắn lỗi vào Loại máy, đọc cả lỗi cũ ghi nhầm vào ngày. Bảng hiện 8 cột, nhãn 1 cột, Không nhận diện được, giữ chuỗi 2026-12-01. Ba cột đầu 55/73/115 px. Các hàng 35/57/80 px. Bảng Trial rộng 1834 px, QA tách riêng 1888 px. File lỗi Sheet1 giống 12/12 ô và 6 độ rộng mặc định, tiêu đề Calibri 12 đậm. |
| AT-34 | [Lô 3998](https://trial.1office.vn/apps/timekeep-furlough-furlough/import-detail?ID=3998), từ 2 đến 3, A/E/F. QA_AT35_1512_TN nhận 0,5 ngày 17/12, QA64_MISSING_1712 lỗi. Trước sửa Helios không ghi cả lô. Nay mở thẳng chi tiết, 1/2, tổng phép 2,5 và tồn 1,5. Dùng số hàng máy chủ, chỉ ghi dòng hợp lệ, không bỏ qua lỗi cấp tệp hay cho phép ghép một cột vào nhiều trường. [Lô 4002](https://trial.1office.vn/apps/timekeep-furlough-furlough/import-detail?ID=4002) 1/1 đặt lại phép năm 0, tổng 2, tồn 1 trên Trial và QA. Lịch sử import được giữ. Ghi chú QA lưu nguồn import, Trial hiển thị --. |
| AT-35 | Trên hai giao diện mở tùy chọn ứng phép và nghỉ không lương dài hạn, bỏ thay đổi bằng tải lại. Không lưu cài đặt chung. Cùng chu kỳ tháng 7 đến tháng 6, số phép nhập nói trên hết hạn 31/07/2027. PGlite tính lại hai lần cho hai nhân sự trước và sau hủy đơn nghỉ dài ngày. Đọc sáu tệp tháng 11, tháng 12 và năm. QA thâm niên tồn 1 cả hai trạng thái. Đây là kiểm tra QA riêng. |
| AT-37 | Trên mẫu Trial 552, ngày 10/12 và tổng đều 1\|0, chuẩn 2. QA chọn mẫu tương ứng qua Xem theo có cùng ba giá trị. Chuyển tab tổng hợp quay về bảng mặc định ở cả hai bên. Hai file theo ngày ở bảng mặc định giống 74 ô tiêu đề, 34/37 độ rộng. Hai bên đang có nhân sự và số công chuẩn khác nhau. Không dùng hai dòng khác mã để kết luận khớp tính công. Xem [đối chiếu cùng mã ở mẫu 552](2026-12-17-at32-39-import-filters.md). |
| AT-38 | [Lô 4001](https://trial.1office.vn/apps/timekeep-attendance-full/import-detail?ID=4001) mã không tồn tại ngày 17/12, 0/1, không tạo lịch. Excel lỗi giống 8/8 ô và 4 độ rộng. [Lô 3999](https://trial.1office.vn/settings/timekeep-attendance-settings-shift/importdetail?ID=3999&name=) thiếu mã ca, 0/1 ở chi tiết, không tạo ca. Trial báo thành công 1 trước khi hiện lỗi. Helios mở thẳng kết quả lỗi, chỉ báo thành công khi ghi đủ. Bốn biểu mẫu máy, phép, lịch và ca cùng dùng Thông báo khi thiếu file. Thử đóng bằng nút và Escape, đính kèm và nộp lại. |
| AT-39 | Đọc file của 10 chi tiết trên cả hai hệ thống. Khớp tên trước phần số bản sao trình duyệt thêm. Ba tên không dấu theo tháng, các báo cáo khác theo tiêu đề và ngày. Tổng giờ làm thêm có hậu tố đầu tháng tới ngày xuất theo giờ Việt Nam. Đã đo trực tiếp tháng 12, kiểm thử tự động quý 4. Giờ theo phòng ban dùng định dạng bảng và co cột theo dữ liệu. 9/10 độ rộng giống nhau, tên phòng dài khác nhau. |

## Chi tiết Excel báo cáo

Tám báo cáo có tiêu đề cố định trùng theo ô và kiểu, lần lượt đơn làm thêm 9, muộn 10, sớm 10, thời gian làm việc 10, giờ theo phòng ban 10, tổng hợp 10, tổng số giờ làm thêm 22 trên hai hàng và làm thêm thực tế 9. Báo cáo đi muộn trống ở Trial và khi lọc 16–17/12 trên QA vẫn xuất được hàng tiêu đề. Hai báo cáo đơn nghỉ và vắng mặt lần lượt giống 5 và 4 trường đầu. Danh mục khác nhau nên số cột thực lần lượt 23/6 và 34/6 ở Trial/QA. Không ghi cứng nhãn riêng của Trial. Không so tổng giữa hai tập nhân sự khác nhau.

## Phân quyền và giới hạn

- PGlite từ chối 10 báo cáo khi chưa được cấp. Với 9 báo cáo cấu hình được, kiểm tra 36 trường hợp theo cá nhân, vai trò, phòng và vị trí, giới hạn trong phòng, từ chối ghi và thu hồi. Công ăn qua 6 bộ lọc, 6 ca phân quyền kỳ mở và 6 kỳ khóa, thu hồi quyền đọc. Các bài test guard cho sáu mục chạy cùng bộ API.
- Lần này không mở lại BASIC hay thay đổi người xem trên Trial. [Đợt kiểm tra BASIC](2026-12-17-at32-39-fractional.md) bị từ chối khi chỉ có quyền xem phòng. Chưa xác nhận người xem theo nhóm được phép xem đúng phòng trên Trial. Không mở rộng quyền sang toàn công ty.
- Chưa có thiết bị thật và tháng HR chốt để đối soát. Chưa bao phủ mọi biến thể hợp đồng, chuyển kỳ, ghi đè máy, ca nhiều khoảng, công ăn tùy công thức hoặc ngưỡng Hiện tất cả. Không coi lượt kiểm tra URL là nghiệm thu mọi thao tác. Giữ trạng thái partial.
