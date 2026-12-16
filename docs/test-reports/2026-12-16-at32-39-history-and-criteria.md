# 16/12/2026 · Lịch sử nhập và công thức theo ngày

Tiếp nối [đối chiếu phép và báo cáo](2026-12-16-at32-39-grants-and-reports.md). Chrome HELIOSOFFICIAL rộng 1920 px. Production 9f97845 đã đăng nhập. QA dùng Next, Nest, Prisma và PostgreSQL nhúng với dữ liệu riêng, phiên và phân quyền giả lập. Một số trang QA chỉ dựng nội dung bên trong khung. Không ghi dữ liệu thử lên production.

## Kiểm tra trước phát hành

* Máy chấm công, tạo mới, nhập, lịch sử nhập. Bảng phép năm, tháng, nhập, lịch sử và cài đặt phép.
* Công ăn theo ca, làm thêm và tổng hợp. Tự động chấm công dạng danh sách, chia đôi, trình chiếu, nhập và lịch sử. Danh sách, nhập và lịch sử ca làm việc.
* [Danh sách báo cáo](https://office.sunrockgroup.vn/user/attendance/reports) và 10 trang chi tiết. Khớp tiêu đề và nút Export với Trial, không tràn tài liệu ở kích thước đã thử. Danh sách bắt đầu tại 86 × 122 px, rộng từng cột 50, 880 và 904 px. Báo cáo nghỉ có 12 cột so với 23, vắng có 6 so với 34. Cột phát sinh phụ thuộc loại nghỉ và lý do được cấu hình ở mỗi bên. Không thêm cột giả. Hai báo cáo tăng ca không có người ở kỳ mặc định trên production.

## Kết quả theo chức năng

* AT-32. Trial có 8 cột lịch sử nhập máy, production có 7. Bổ sung chọn, bỏ chọn, đếm, xác nhận Xóa và chuyển tới chi tiết. QA nhập một bản ghi, mở chi tiết 7 cột, hủy, xác nhận và tải lại danh sách trống. Ẩn lần nhập bằng bản ghi kiểm toán, giới hạn người tạo có quyền quản lý máy, tối đa 100 ID, không cho ẩn khi đang xử lý. Giữ tệp nguồn, log và máy. Chưa kiểm tra tín hiệu thiết bị thật. Excel toàn bộ trường vẫn dùng trạng thái thực và chữ đọc được thay cho chuỗi HTML của Trial.
* AT-34. Từ danh sách lịch sử nhập phép mở chi tiết với STT, Kết quả, Mã NS, Phép năm, Từ ngày và tổng kết. QA đọc tệp đã ánh xạ, hiển thị 1,25 ngày cho QA34 ngày 05/12/2026. Kiểm thử giá trị 0, lỗi từng dòng, từ chối tệp của người khác hoặc sai loại. Cùng phạm vi người tạo hoặc quản trị hệ thống như danh sách. Dòng tiêu đề 35 px, nội dung 44 px.
* AT-35. Vùng nội dung cấu hình 962 px như mẫu, ngày đầu chu kỳ rộng 171 px và hai bộ chọn tháng rộng 150 px. Bật điều kiện nghỉ không lương dài hạn trên QA và Trial đều mở mốc nghỉ, mốc trở lại. Tải lại không lưu thay đổi. Kiểm thử cục bộ tách bốn tổ hợp phép hưởng lương, không lương và thai sản. Không thay đổi quy tắc cấp phép ở production.
* AT-37. Công ăn tháng 12 theo mẫu QA 586 có 38 cột, lề trên 172 px và 2 hàng tiêu đề cao 35 px. Tách nền thứ Bảy, Chủ nhật, giữ nền trắng cho tổng. Tổng ngày đến 16/12 là 0|48, tổng tháng 0|93, theo ca 0|0, làm thêm 12. Tải ba tệp từ từng bên. Khi mẫu tắt, Trial chỉ xuất tiêu đề dù tab cũ còn dòng. Bật lại riêng mẫu QA một người, xuất lại đủ dữ liệu rồi tắt. So bằng ExcelJS, khớp giá trị và kiểu 333 ô, 111 chiều rộng, tên và cỡ phông cùng căn lề.
* AT-38. Nhập trên QA cùng mã QA_AT27_CTRL_1212 và QA_AT38_INVALID_1612 ngày 10/12/2026 như Trial. Kết quả 1/2, một ô không nhận diện. Chi tiết 6 cột, hàng 57 px. Ghi nhận tên nhân sự Helios thay cho mã số nội bộ Trial, ẩn người ngoài phạm vi. Tệp lỗi 2 × 4 khớp giá trị, kiểu, độ rộng mặc định và phông tiêu đề Calibri 12. Giữ nguyên định dạng tệp mẫu.
* AT-39. Đối chiếu 11 dòng làm thêm trong [mẫu 586](https://trial.1office.vn/apps/timekeep-attendance-template/view?ID=586). DATES!CAL_MEALDAY bằng 3. Thử lần lượt điều kiện trúng và trượt trên Trial, chạy lại qua dịch vụ báo cáo QA. Phạm vi công thức bổ sung chỉ gồm truy vấn DATES có điều kiện bằng ngày hiện tại và các tiêu chí đơn giản. Không tự ghi đè kết quả cũ.

| Công thức CAL_WORKHOUR của OVERTIMES | Làm thêm tháng 12 | Tổng giờ tháng | Làm thêm năm | Tổng giờ năm |
|---|---:|---:|---:|---:|
| =WORKHOUR*2 ban đầu và sau khôi phục | 84 | 92 | 288 | 296 |
| =WORKHOUR*SUMIFS(DATES!CAL_MEALDAY,DATES!DATE,DATE,DATES!CAL_MEALDAY,">0") | 126 | 134 | 330 | 338 |
| =WORKHOUR*(1+SUMIFS(DATES!CAL_MEALDAY,DATES!DATE,DATE,DATES!CAL_MEALDAY,4)) | 42 | 50 | 246 | 254 |

Excel tổng giờ làm thêm năm ở mức 330 giờ khớp 380 ô, 95 độ rộng và phông, căn lề đã so với tệp Trial lưu từ lần trước có cùng kết quả. File mới tải sau khi khôi phục cho 288 giờ, lệch đúng 12 ô giờ ở dòng tổng và nhân sự so với mức 330. Không coi hai tệp này là cùng đầu vào. Đã xác nhận trạng thái Không hoạt động sau lần tải cuối.

## Giới hạn

Chưa đối soát toàn bộ dữ liệu một tháng đã chốt của HR hoặc thiết bị thật. Chưa có dữ liệu tương ứng từng người và từng loại đơn cho mọi báo cáo, chưa kiểm chứng mọi vai trò. Không coi kết quả trên mẫu là nghiệm thu toàn bộ sáu mục.

## Kiểm tra cuối trước phát hành

* Đối chiếu lại hồ sơ QA_AT35_1512_TN đã hoàn nguyên. Năm 2026 có 2 ngày phép, 1 ngày hết hạn, 1 ngày tồn cuối. Tháng 12 còn 1 ngày. Hai tệp tải từ Trial khớp dữ liệu và kiểu 132 ô, 44 độ rộng với tệp từ dịch vụ QA ở cùng trạng thái. Khi chuyển kỳ, Trial đặt lại từ khóa. Helios giữ điều kiện để tránh mở rộng tập nhân sự khi chuyển trang. Mốc trên của bảng cả hai kỳ ở bản cũ thấp hơn Trial 2 px, đã giảm lề tương ứng.
* Chạy lại 10 liên kết QA từ danh sách, cùng tiêu đề và nút xuất với Trial, không tràn chiều rộng trang. Dữ liệu QA chưa có dòng đơn nghỉ và vắng ở kỳ mặc định. Đã thử lại liên kết từ lịch sử tới chi tiết phép sau khi sửa kiểu đường dẫn trong Next.
* Cài sạch, đạt 1.951 kiểm thử API, 119 tích hợp, 100 web và 25 triển khai. Kiểm tra kiểu, lint 0 lỗi và 87 cảnh báo, audit chặt 0 lỗi và 0 cảnh báo. Build API, Next Turbopack và Webpack đạt trước lần căn lại 2 px. GitNexus báo phạm vi rất cao với nhiều kết quả trùng tên INPUT. So với origin/main có 29 tệp, không thay đổi schema hay migration.
