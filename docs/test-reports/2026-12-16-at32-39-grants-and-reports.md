# 16/12/2026 · Đối chiếu máy, phép, lịch và báo cáo

Chrome HELIOSOFFICIAL, màn hình 1920 px. Kiểm tra tiếp [lần trước](2026-12-16-at32-39-layout.md). Helios QA dùng giao diện Next, dịch vụ Nest, Prisma và PGlite. Phiên, kiểm tra quyền của môi trường thử và bộ nhớ tùy chọn dùng dữ liệu giả lập. Không tạo dữ liệu QA trên production.

## AT-32 và AT-38 · Máy chấm công và lịch tự động

Chọn một dòng trên mỗi danh sách Trial. Các thao tác Xóa và Export ở thanh trên, số dòng đã chọn ở thanh dưới. Hủy chọn trường vẫn giữ dòng. Bỏ chọn khôi phục thao tác của danh sách. Helios QA đã thử cả hai hướng. Xóa và Export cùng bắt đầu ở x = 82 và 147 px như mẫu. Menu xuất có ba mục. Hộp chọn trường rộng 582 px. Sau khi yêu cầu xuất được chấp nhận, Helios lưu các khóa cột theo tài khoản và loại danh sách. Tải lại và mở lại đúng ba trường máy, hai trường lịch, không lưu ID dòng.

* Máy QAAT321512 trên Trial, một bản ghi, các cột Mã máy, Số log, Số nhân sự. Khi chưa có log, khớp 6/6 ô và độ rộng 14, 10, 14. Thêm một log cục bộ thì hai số đếm cùng thành 1. Lần này không đẩy lệnh tới thiết bị thật. Tình trạng kết nối và các mã HTML trong file toàn bộ trường vẫn có khác biệt như lần trước.
* Trial lịch 329 của QA_AT2627_NB_1312B ngày 13/12. QA dùng lịch cùng ngày của QA_AT27_CTRL_1212. Xuất Nhân sự, Bắt đầu từ cả hai giao diện. Hai cột rộng 10,4 và 14. Khớp hai nhãn và ngày. ID trên Trial là 13155, Helios dùng UUID của hồ sơ cục bộ. Kiểm tra tạo lịch cục bộ làm thời gian từ 0 thành 480 phút, một công, một bản ghi kiểm toán, không tạo log máy. Chưa đo đủ các trường hợp ca chồng giờ và checkout theo vị trí.

## AT-34 và AT-35 · Thay thế phép năm

[QA 13165](https://trial.1office.vn/apps/timekeep-furlough-furlough?s=QA_AT35_1512_TN) có hai ngày thâm niên, hết hạn một ngày. Dùng Sửa phép trực tiếp cấp 1,25 ngày 28/11 và 2 ngày 03/12. Thay đổi dòng sử dụng để đo ba trường hợp.

| Ngày sử dụng | Dùng | Phép năm cũ hết hạn | Thâm niên còn | Tổng còn |
|---|---:|---:|---:|---:|
| 30/11 | 1,5 | 0 | 0,75 | 2,75 |
| 30/11 | 0,5 | 0,75 | 1 | 3 |
| 05/12 | 0,5 | 1,25 | 0,5 | 2,5 |

Cấp mới làm hết hạn phần chưa dùng của lần cấp trước. Các lần dùng trước mốc cấp mới được phân bổ lại khi tính đầu kỳ tháng 12. Giữ độ chính xác của sổ và làm tròn từng ô xuất thành một chữ số thập phân như Trial. Đối chiếu tệp năm, tháng 12 của dòng đầu và tháng 12 dòng hai, khớp 198 ô và 66 độ rộng cột. Năm có các cột đầu rộng 54, 142, 192, 227, 94 px như Trial. Cấu hình chung không đổi. Đã bỏ ba dòng thử, kiểm tra lại còn 1 ngày. Chưa có dữ liệu nghỉ dài hạn nhiều lần để xác nhận mọi tổ hợp.

## AT-37 và AT-39 · Công ăn và báo cáo làm thêm

[Mẫu thử 586](https://trial.1office.vn/apps/timekeep-attendance-template/view?ID=586) chỉ có QA_AT27_DEPT_560. Tạm kích hoạt, đổi OVERTIMES!CAL_WORKHOUR từ `=WORKHOUR*2` thành `=WORKHOUR*SUMIFS(DATES!CAL_MEALDAY,DATES!DATE,DATE)`. Cột ngày có giá trị 3, cột cùng tên ở bảng ca và làm thêm có giá trị 1. Sau tính lại, đối chiếu 11 dòng với dịch vụ QA. Tháng 12 tăng từ 84 lên 126 giờ, thực tế 126, tổng làm thêm năm từ 288 lên 330, giờ làm việc 338. Tổng công ăn theo ngày 93, theo làm thêm 12, riêng 10/12 có hai suất. Đã trả công thức về nhân hai, tính lại, xác nhận 84 và 288, trả mẫu về Không hoạt động.

* Công ăn ở x = 86, y = 172,5. Năm cột đầu 54, 153, 182, 227, 198 px. Tính độ rộng theo nội dung trên trang và dùng chung cho điểm ghim. Dữ liệu bảng công ăn QA lấy từ kết quả đã tính của dịch vụ Helios. Xuất lại ba tệp QA theo đúng công thức SUMIFS của bộ Trial lúc 17h30, khớp nội dung và kiểu 333 ô cùng 111 chiều rộng. Bộ dùng hằng số 3 khác bộ SUMIFS ở 17 ô ngày, 5 ô ca, 5 ô làm thêm. Không trộn hai bộ khi so sánh. Khi cuộn hết 579 px đã sửa chữ STT bị cắt và xác nhận bốn cột ghim thẳng hàng, không có ô bị tràn trên mẫu 586.
* [Tổng giờ làm thêm](https://trial.1office.vn/timekeep-report-report/overtimeall) có nhóm tháng rộng 772 px, tiêu đề 35 và 89 px. Số 0 của nhóm hiển thị hai dấu gạch, trong Excel vẫn là số. So sánh 380 ô của 4 hàng, 95 chiều rộng, vùng gộp, phông chữ, căn lề, xuống dòng và viền trái, dưới bằng ExcelJS. Không thấy sai khác ở các thuộc tính đã so sánh trên mẫu này.
* Công thức lưu cho báo cáo hỗ trợ SUMIFS và AVERAGEIFS theo đúng một điều kiện ngày hiện tại trên DATES, với hằng số và biểu thức số phụ thuộc ngày. Các nguồn phức tạp hơn như dữ liệu nhiều ca hoặc nhiều điều kiện chưa được xác minh, dùng cơ chế dự phòng của báo cáo. Ảnh hưởng tới lần tính mới, không tự tính lại kỳ cũ.

## Kiểm tra bổ sung trên Chrome

Danh sách Trial và QA cùng vị trí 86 × 122 px tính từ góc trên bên trái, cột 50, 880 và 904 px. Mở lại cả 10 liên kết trong mỗi danh sách. Khớp thứ tự, tiêu đề trang, kỳ mặc định và nút Export, không tràn ngang tài liệu. Chiều cao hàng thay đổi theo người xem. Kỳ 01–16/12, QA thiếu dữ liệu đơn nghỉ và đơn vắng, Trial không có dòng đi muộn, về sớm và tổng hợp. Các bảng này chưa có cùng tập dữ liệu để so khớp từng dòng.

## Kiểm thử

Bản cài sạch đạt 1.940 kiểm thử API, 119 tích hợp, 100 web, 25 triển khai. Typecheck, audit chức năng chặt, build API, Next Turbopack và Webpack đạt. Lint 0 lỗi và 87 cảnh báo. Không có migration. Chưa đủ cơ sở đóng cả sáu mục. Chi tiết giao diện và dữ liệu thật trên production cần kiểm tra sau chuyển bản.
