# Đối chiếu nhập Excel và báo cáo ngày 17/12/2026

## Production trước thay đổi

Chrome HELIOSOFFICIAL đã đăng nhập ở 1721936. Lượt 14h kiểm tra lại [33 trang](2026-12-17-at32-39-production33.md), gồm cả liên kết chi tiết phép từ bảng thật. 33/33 đúng URL và có nội dung, không tràn ngang toàn trang. Đối chiếu URL và bảng dữ liệu để loại cảnh báo nhầm do tên hồ sơ thử có chữ đăng nhập. 10/10 chi tiết báo cáo có Export. Hai báo cáo đơn làm thêm và làm thêm thực tế trống trong kỳ. Không ghi dữ liệu production.

| Mục | Trang trong danh sách | Đối chiếu và thay đổi |
| --- | --- | --- |
| AT-32 | 1–4 | Máy chấm 3 dòng, tiêu đề 45 px, thân 54 px. Import trên Trial có 14 trường, mặc định 5 dòng. Thêm tìm kiếm giới hạn danh mục, thêm dòng để trống cả hai ô. |
| AT-34 | 5–9 | Phép năm, tháng, nhập, lịch sử và chi tiết. Trial có 7 trường, mặc định A/E/F. Không tự điền D theo số dòng. Thử tìm Mã nhân sự trên QA. |
| AT-35 | 10 | Đối chiếu Cài đặt chung và Cài đặt đối tượng. Bấm tiêu đề chỉ mở hoặc đóng từng nhóm, không rời trang. Thử giữ giá trị Đến hàng bằng 9 trên form nhập ca. Giữ thêm đường dẫn Ngày nghỉ lễ của Helios. |
| AT-37 | 11–14 | Toàn công ty và ba chế độ. Trên Trial, Cài đặt mở Ca làm việc. Dùng cùng điều kiện hiện liên kết với menu module. QA giả lập quyền chỉ xem bảng công trên mẫu riêng có Export, không có Cài đặt. Quyền quản lý có cả hai trên mẫu và ba tab công ty. Không thay guard API. |
| AT-38 | 15–22 | Ba chế độ lịch tự động, import và lịch sử, danh mục ca, import và lịch sử. Trial tự động có ba trường A/B/C, ca có 36 trường, chín dòng mặc định. Helios giữ thêm Các khoảng làm việc để đọc đủ tệp 37 cột. |
| AT-39 | 23–33 | Danh sách và mười chi tiết. Mở 10 bộ lọc mẫu. Giờ theo phòng và làm thêm thực tế dùng ngày đầu tháng đến hôm nay. Tổng giờ làm thêm có lịch tháng dạng MM/YYYY, quý, năm. Các báo cáo ngày còn lại để trống trước khi chọn. Chọn hai phòng trong QA, bỏ riêng một phòng, lọc và kiểm tra URL cùng kết quả. Thử tháng 11, quý 4 và trạng thái Có. |

## Tệp và dữ liệu kiểm thử

- Dùng đúng một tệp chín cột tạo QASHIFT58 đang tắt trên Trial và Helios QA. Ca 08:00–17:00 nghỉ 12:00–13:00, 8 giờ, 1 công. Trial trả thông báo rồi chuyển đến chi tiết 3997 khi đóng. Trước sửa, hai cột Qua ngày và Giờ làm thêm giữa ca bị điền giá trị mặc định. Sau sửa, so tại Chrome 32/32 cột danh sách, 11/11 ô chi tiết, so Excel theo mã khớp 37/37 giá trị văn bản. Đã xóa đúng ca này với sự đồng ý của người dùng, xác nhận Trial về 42 ca, không còn mã thử. Không xóa lịch sử nhập.
- Hai cột Boolean cho phép null trong Shift chỉ lưu dấu ô trống của lần nhập mới. Không sửa ca cũ, không hồi dựng dữ liệu đã mất. Kiểm thử hai cách nhập để trống và chỉ định Không cho cùng DTO tính công. Mặc định chỉ áp dụng khi chưa có ánh xạ hợp lệ của chính tài khoản. Chặn cột E có tiêu đề Giờ nghỉ khi đang ghép Tổng công. QA nhập ngày Excel 06–09/12/2026 trên lịch tự động thành công 1/1. Thử tìm kiếm, Escape trên cả bốn form.
- Mẫu công ăn Trial 552 và dữ liệu QA tương ứng. Xuất Excel theo ngày, theo ca, làm thêm ở cả hai bên. Đối chiếu hai hàng tiêu đề và một dòng mã QA chung trên ba cặp tệp, khớp 333/333 ô theo kiểu và nội dung cùng 111/111 độ rộng. QA có thêm một người đối chứng. Không suy rộng ra toàn công ty.
- Kiểm thử máy, phép, báo cáo và quyền trước đó ở [bộ lọc](2026-12-17-at32-39-filters.md), [phân quyền](2026-12-17-at32-39-permissions.md) và [dữ liệu thử](2026-12-17-at32-39-fractional.md). Chưa có đầu vào để đối soát máy thật và tháng HR chốt. Chưa xác nhận nhóm quyền được phép xem theo phạm vi hẹp trên Trial, mọi biến thể hợp đồng và nghỉ dài hạn hay mọi nhánh kỳ chốt. Không cấp quyền rộng hơn phòng thử. Giữ sáu mục partial.
