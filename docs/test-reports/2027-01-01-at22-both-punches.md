# AT-22 · Một đơn bổ sung đủ chốt Vào và Ra

Đo ngày 31/12/2026 trên [1Office Trial, bảng 553 tháng 12](https://trial.1office.vn/apps/timekeep-attendance-attendance?view_id=553&month=12&year=2026). Kiểm tra HOFF ngày 01/01/2027. Dùng cùng hồ sơ Chrome HELIOSOFFICIAL cho Trial và HOFF.

## Dữ liệu thử

Lịch 1107 chỉ có QA_AT27_CTRL_1212 vào ngày 21/12/2026. Ca JGA làm 08:00–17:00, nghỉ 12:00–13:00, chuẩn 480 phút. Không có chốt gốc. Đơn 328 có hai dòng Vào 08:09 và Ra 16:49, cùng lý do Quên chốt vân tay. Cả hai dòng ghi Phạt tiền là Không. Người duyệt xử lý đủ hai bước.

## Công và tiền phạt

| Trạng thái | Bảng 553 và HOFF mặc định | Số lần quên | Phạt của mẫu 553 | HOFF theo công thức công ty, dữ liệu giả |
|---|---|---:|---:|---|
| Trước khi gửi | Vắng, 0 công | 0 | 0 ₫ | 0 công, 200.000 ₫ |
| Đang chờ | Vắng, 0 công | 0 | 0 ₫ | 0 công, 200.000 ₫ |
| Đã qua bước đầu | Vắng, 0 công | 0 | 0 ₫ | 0 công, 200.000 ₫ |
| Đã duyệt đủ | 7,6667 giờ, 0,9583 công | 2 | 0 ₫ | 7,8 giờ, 0,98 công, 68.000 ₫ |
| Thu hồi hiệu lực đơn | Vắng, 0 công | 0 | 0 ₫ | 0 công, 200.000 ₫ |

- Sau duyệt, 520 phút giữa hai giờ trừ 60 phút nghỉ còn 460 phút. Đi muộn 9 phút và về sớm 11 phút. Một đơn, hai mốc được duyệt, một mã lý do `NO_FINGER` cho ca. Bảng 553 không áp dụng phạt tiền.
- Chạy dữ liệu giả với chức danh Nhân viên Fulltime và không có lượt đi muộn nào khác trong kỳ. Đọc 14 công thức của mẫu đang hoạt động trên production trong giao dịch chỉ đọc. Khi chưa duyệt đủ, công thức phạt nghỉ không lý do tính 200.000 ₫. Khi duyệt xong, khoản đó về 0. Công thức quên chốt dựa vào mã lý do của ca nên tính 50.000 ₫ một lần. Đi muộn tính 9 × 2.000 ₫. Về sớm 0 ₫.
- Mẫu công ty cộng lại 9 phút đã phạt đi muộn khi tính giờ và công. Tỷ lệ 469/480 làm tròn thành 0,98 công, còn 469/60 làm tròn thành 7,8 giờ. Giữ nguyên 460 phút làm thực tế. Con số này phụ thuộc chức danh và dữ liệu cả kỳ.
- Không tạo đơn, chốt hay khoản khấu trừ cho nhân viên trên production. Giữ cấu hình doanh nghiệp và dữ liệu kỳ đã chốt.

## Sai khác đã sửa

Bảng HOFF không có công thức riêng từng đọc số công lưu đến hai chữ số và hiển thị 0,96 công, 7,67 giờ. Excel vẫn cho 0,9583 công và 7,6667 giờ. Bảng nay dùng dữ liệu gốc của một ca đã giải trình đủ giờ khi chính sách tính theo thời gian thực và các giá trị còn khớp. Chi tiết ngày, thống kê và tổng công sử dụng cùng số liệu. Không can thiệp công thức riêng, điều chỉnh tay, ca tách ngày, nhiều ca, quy tắc làm tròn khác hoặc ngày thiếu dữ liệu gốc.

Trên Trial, ô đã duyệt có ký hiệu IO, thẻ Đơn từ có một đơn và Chốt vân tay có hai mốc từ đơn. HOFF trước đó chỉ liệt kê chốt gốc. Nay màn hình ghép giờ từ giải trình đang hiệu lực theo thời gian, ghi rõ nguồn và chiều, ưu tiên chốt gốc trùng giờ. Không thêm bản ghi máy, không dùng giờ từ đơn đã thu hồi.

## Kiểm thử

- PostgreSQL tách biệt với đủ migration, kiểm tra trước nộp, chờ duyệt, sau bước một, sau bước hai, tính lại và hủy. Người gửi không tự duyệt được, người ngoài không xem được đơn. Có kiểm tra bảng của nhân viên và quản trị, số lần, công thức riêng, Excel, kết quả khi tính lại, và dữ liệu gốc. Xóa các cơ sở dữ liệu tạm sau kiểm tra.
- Trên Chrome, mở 5 thẻ Tổng hợp, Đơn từ, Chốt vân tay, Phạt và Tiến trình tính công bằng thành phần web HOFF, chạy riêng trên máy với dữ liệu trả về từ kiểm thử. Kiểm tra mẫu mặc định và công thức doanh nghiệp. Kiểm tra không có chốt trước quyết định cuối, sau thu hồi.
- Mỗi lần đối chiếu gồm 17 ô SHIFTS, 14 ô DATES và 10 ô MONTH. So thêm giờ và lý do trên CHECKINOUTS. Dùng năm tệp Trial cho sáu lượt so, trong đó lượt tính lại HOFF dùng cùng mốc đã duyệt. Đối chiếu 246/246 ô, cả khi tính lại bản sao bằng LibreOffice Calc. Kiểm tra riêng các công thức phạt của công ty trên bản sao HOFF.
- API qua 328 bộ với 3.172 kiểm thử, nhóm kiểm thử web qua 69 trường hợp. Đã kiểm tra kiểu API và web, build API và web, ESLint và kiểm tra tính năng. Không cần migration mới.

## Khôi phục Trial

Hoàn duyệt đơn 328, cả bốn trang Excel khớp trước khi nộp. Hoàn duyệt lịch 1107, cả 95 ô trên dòng QA và bốn trang Excel khớp trước khi gắn ca. Không có chốt gốc nào để xóa. Hai bản ghi đã về trạng thái chờ duyệt.
