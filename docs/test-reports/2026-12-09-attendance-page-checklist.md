# Đối chiếu từng trang Chấm công — 09/12/2026

Nguồn: mở trực tiếp 1Office Trial trên Safari với vai trò Admin; thao tác mở/xem/hủy. Helios QA dùng web3150/API4150 và DB clone riêng. Phạm vi phát hành: `efaeda9` + `a84c75c`. Không tạo/sửa dữ liệu nghiệp vụ Trial hoặc production trong lượt hậu kiểm.

**Chưa được coi là giống toàn bộ Trial.** Các dòng chưa hoàn chỉnh giữ trạng thái mở; AT-26/27/36/37/38 vẫn partial. Đọc chi tiết tính toán và dữ liệu kiểm chứng trong [báo cáo khảo sát](2026-12-09-attendance-trial-survey.md).

## 1. Danh sách và cấu hình mẫu bảng chấm công

| Điểm đối chiếu | Kết quả hiện tại |
|---|---|
| Điểm vào menu Chấm công, Tạo nhanh | Có route thật, mở đúng form mẫu |
| Hoạt động/Không hoạt động/Tất cả và số bản ghi | Đã nối API; QA đổi trạng thái rồi khôi phục, số đếm đúng |
| Chọn dòng/thanh thao tác/trạng thái hàng loạt | Đã có; kiểm tra quyền người tạo/Admin và transaction audit |
| Menu chuột phải, Từ khóa, Đi tới bảng, Sửa, Nhân bản | Có menu thật và nút truy cập bằng bàn phím; clone/hủy không tăng số mẫu |
| Tìm kiếm/phân trang/Export | Có trang/chọn dòng/toàn kết quả; XLSX thật |
| Form toàn trang, hai tab, thanh lưu/hủy cố định | Đã sửa theo Trial; Safari100/150/200% |
| Tên, chu kỳ, ngày hiệu lực, tháng tính lại, hoạt động | Lưu DB, đọc lại; lịch chọn đóng đúng |
| Cột hiển thị | Có các cột hỗ trợ; chưa đủ toàn bộ cột Trial |
| Danh sách/Đối tượng, bộ lọc nhân sự | Có dữ liệu thật; giao phạm vi quyền hiện có |
| Người xem theo toàn bộ/công ty/chi nhánh/phòng ban | Lưu DB và giao DataScope; chưa nghiệm thu đủ mọi vai trò bằng Safari |
| Kiêm nhiệm | Lọc theo khoảng hiệu lực; chưa phải tách dòng theo mọi lịch sử công tác |
| Công thức cấp ca/ngày/làm thêm/tháng | Có interpreter an toàn, kiểu số/chữ, dependency và báo lỗi |
| Hiện/Ẩn và tên cột tháng | Áp dụng báo cáo mẫu theo phạm vi; chưa hoàn tất tích hợp mọi giao diện cá nhân |
| Các bảng đơn từ/tất cả từ khóa/SUMIFS/range | Chưa đủ, không trình bày như đã hỗ trợ |
| Công chuẩn 11 cách, nhóm phòng ban/vị trí | Lưu DB/API; fixture tháng12 cho27công chuẩn |
| Tách dòng theo phòng ban/vị trí/lương/hợp đồng | Đã quan sát Trial; chưa hiện thực đầy đủ |
| Hệ số làm tròn giờ chốt | Đã đọc tooltip Trial; chưa áp dụng riêng theo mẫu; không thay bằng làm tròn tổng công |
| Sáu kiểu hiển thị công/giờ và kế thừa cài đặt chung | Đã mở selector Trial; chưa nối đủ vào báo cáo mẫu |
| Hạn mức tăng ca/ngưỡng giờ làm thêm | Đã thấy trong Trial; chưa hoàn tất nghiệp vụ riêng theo mẫu |
| Ghi chú có định dạng | Chưa có tương đương editor của Trial |

## 2. Báo cáo của mẫu bảng công

| Điểm đối chiếu | Kết quả hiện tại |
|---|---|
| Ngày/thứ, cuối tuần, ghim STT/mã/tên | Đã sửa; kiểm cuộn ngang không đè tiêu đề |
| Cột theo cấu hình, công thức tháng, tên hiển thị | Lấy cấu hình/API thật |
| Tổng công/phút/công chuẩn | Fixture0.5công/240phút/27công chuẩn, đối chiếu DB và Excel |
| Export | Tải qua Safari, đọc độc lập nội dung XLSX |
| Công thức lỗi/thiếu dữ liệu nhiều ca | Trả null/vấn đề, không giả số0 |
| Đủ toolbar, Chi tiết bảng công, Import, chốt mẫu riêng | Chưa đầy đủ; không thêm nút không có hành vi thật |
| Công thức mẫu ghi đè công gốc/payroll | Chưa hỗ trợ; bản này không thay AttendanceDay hoặc nguồn lương |

## 3. Bảng chấm công ăn

| Điểm đối chiếu | Kết quả hiện tại |
|---|---|
| Ba tab theo ca/làm thêm/tổng hợp | Đã đối chiếu Trial và mở lại QA |
| Bộ chọn tháng/mẫu, Export, Cài đặt | Tháng dùng picker chung; Cài đặt mở danh sách ca đúng điểm đến Trial |
| Hai hàng tiêu đề, cuối tuần, ghim cột nhân sự | Đã kiểm cuộn ngang |
| Công ăn theo công thức CAL_MEALDAY | Nối công thức mẫu, bỏ ngưỡng nhập tay của người xem |
| Tổng hợp = theo ca + làm thêm | Fixture1/0/1 sau lưu công thức240phút |
| Dạng cặp1|0 trên Trial | Chưa có đủ bằng chứng định nghĩa hai thành phần; Helios không tự tạo thành phần thứ hai |
| Đủ tình huống nhiều ca/đơn làm thêm/đơn nghỉ/quyền | Chưa nghiệm thu tương đương hoàn toàn Trial |

## 4. Tự động chấm công

| Điểm đối chiếu | Kết quả hiện tại |
|---|---|
| Danh sách/cột/bộ lọc/phân trang/Import/Export | DB/API thật; import có mẫu và preview |
| Tạo nhanh qua dấu+ | Hộp rộng nhiều nhân sự, các thông tin tổ chức chỉ đọc |
| Sửa bằng chuột phải | Hộp nhỏ584px, mã/tên chỉ đọc và cặp ngày, đúng khác biệt tạo/sửa của Trial |
| Hủy rồi Tạo nhanh lần nữa | Reset về1dòng, bỏ new=1 |
| 16dòng/100–150%/lịch/Escape/footer | Đã kiểm thực tế; sửa khe trên stickyheader ở a84c75c |
| Quy tắc theo nhân sự và cờ ca | Engine/scheduler đọc hiệu lực; không tạo raw punch giả |
| Kiểm tính tự động fixture riêng | Vắng0→1công/540phút/0log, sau kiểm đã khôi phục0; audit/job thành công |
| Khoảng hiệu lực chồng lấn | Helios chặn; Trial có dữ liệu chồng lấn, chưa xác nhận quy tắc xử lý tương đương |
| Checkout tự động theo vị trí/nhắc nhở | Chưa hoàn tất tương đương Trial |
| Ma trận quyền đầy đủ | Guard/scope có kiểm thử; còn nghiệm thu GUI từng vai trò |

## Trạng thái phát hành

Đã push main. Máy chủ chạy bộ kiểm thử/build độc lập rồi mới chuyển phiên bản. Safari Admin18:14 vẫn thấy UI cũ, API status18:20 vẫn404; health DB/Redis/workerup. Chưa có xác nhận live. Đã hỏi địa chỉ aaPanel VPS160 để đọc nhật ký bằng Safari; hiện không có SSH config/connector và không điều khiển Chrome theo yêu cầu trước. Không lấy QA thay cho production.
