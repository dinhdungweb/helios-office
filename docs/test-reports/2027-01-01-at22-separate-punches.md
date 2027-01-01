# AT-22 · Hai đơn bổ sung Vào và Ra trong cùng ngày

Ngày 01/01/2027, kiểm tra trên Chrome HELIOSOFFICIAL với [bảng 553, tháng 12/2026 trên 1Office Trial](https://trial.1office.vn/apps/timekeep-attendance-attendance?view_id=553&month=12&year=2026). Dùng PostgreSQL riêng cho HOFF. Chỉ đọc công thức của bảng công ty trên production. Không lập đơn, ghi chốt hay khấu trừ của nhân viên thật.

## Dữ liệu và trình tự

Hồ sơ QA_AT27_CTRL_1212 ban đầu trống ngày 21/12/2026. Lịch 1108 gán ca JGA 08:00–17:00, nghỉ 12:00–13:00, chuẩn 480 phút. Không tạo chốt máy. Đơn 329 chỉ bổ sung Vào 08:09. Đơn 330 chỉ bổ sung Ra 16:49. Cả hai dùng lý do Quên chốt vân tay (NO_FINGER) và mục Phạt tiền ghi Không.

Gửi cả hai đơn. Trên Trial duyệt đủ hai bước của đơn Vào trước, sau đó duyệt lần lượt hai bước của đơn Ra. Hoàn duyệt Vào trước để đo trạng thái chỉ còn Ra, rồi hoàn duyệt Ra. Thử thêm chiều duyệt ngược lại trên HOFF. Mỗi đơn chỉ có hiệu lực khi qua bước cuối của chính đơn đó.

| Trạng thái trên Trial | Số mốc từ đơn | Công và giờ theo 553 và HOFF mặc định | Muộn / sớm (phút) | Phạt 553 | Phạt theo công thức công ty trên hồ sơ giả |
|---|---:|---|---|---:|---:|
| Có lịch, chưa có đơn được duyệt đủ | 0 | 0 công, 0 giờ, vắng | 0 / 0 | 0 ₫ | 200.000 ₫ |
| Duyệt đủ 329 | 1 | 0 công, 0 giờ, thiếu Ra | 0 / 0 | 0 ₫ | 50.000 ₫ |
| Duyệt thêm bước một của 330 | 1 | 0 công, 0 giờ, thiếu Ra | 0 / 0 | 0 ₫ | 50.000 ₫ |
| Duyệt đủ cả hai | 2 | 0,9583 công, 7,6667 giờ | 9 / 11 | 0 ₫ | 68.000 ₫ |
| Hoàn duyệt 329 | 1 | 0 công, 0 giờ, thiếu Vào | 0 / 0 | 0 ₫ | 50.000 ₫ |
| Hoàn duyệt cả hai, giữ lịch | 0 | 0 công, 0 giờ, vắng | 0 / 0 | 0 ₫ | 200.000 ₫ |

- Hai giờ cách nhau 520 phút. Trừ 60 phút nghỉ còn 460 phút. Trial hiển thị IO, nhóm hai mốc vào thẻ Đơn từ (1) và ghi hai chốt trong thẻ Chốt vân tay (2). Excel ghi hai lần quên chốt. Sau khi duyệt đủ, so với một đơn gộp 328 chỉ khác mã lịch tại SHIFTS!CF3.
- Đọc 14 công thức từ bảng công ty. Giả định chức danh Nhân viên Fulltime, ngày làm việc thường, không có lần đi muộn nào khác trong kỳ. Khi chỉ có một chiều, phạt vắng mất hiệu lực. Hai chiều cùng lý do trong một ca chỉ bị tính 50.000 ₫ một lần. Lúc đủ hai chiều có thêm 9 × 2.000 ₫ đi muộn, về sớm 0 ₫. Mẫu cộng lại 9 phút đã phạt để tính công và giờ, làm tròn 469/480 thành 0,98 công và 469/60 thành 7,8 giờ. Giữ nguyên số phút làm việc thực tế và chính sách của công ty.

## Sửa và kiểm thử HOFF

- Trước đây đơn đầu chặn mọi đơn giải trình khác cùng ngày. Khi tạo, sửa và gửi, HOFF giờ chỉ chặn chiều trùng với đơn chờ duyệt hay đã duyệt của cùng nhân viên và ngày công. Giữ quy định về kỳ khóa và hạn mức theo lý do. Hai bản nháp cùng chiều gửi đồng thời trên PostgreSQL chỉ một bản được nhận. Vẫn gửi được chiều bổ sung.
- Khi ca đã vắng hoàn toàn, không có chốt và không có nghỉ phép, chỉ số tổng ngày nghỉ LEAVE của ca và ngày trước đây trả 0. Nay giá trị ca này là 1, về 0 khi có một chiều được duyệt. Không cộng vào phép năm hoặc nghỉ không lương. Thử thêm ca chưa kết thúc và trường hợp nghỉ một phần.
- PostgreSQL tách biệt với đầy đủ migration. Kiểm tra duyệt theo hai thứ tự, tính lại, thu hồi lần lượt, giới hạn, chốt gốc, hiện tượng gửi trùng và trường hợp một đơn gộp. Dọn cơ sở dữ liệu tạm sau khi chạy. Không cần migration mới. Không đổi giao diện.
- 3.177 kiểm thử API, 164 kiểm thử đầu cuối, tích hợp PostgreSQL, ESLint, kiểm tra kiểu và build API đều đạt.
- So 15 lượt HOFF với các trạng thái tương ứng trong 7 bản xuất Trial. Mỗi lượt so 23 ô SHIFTS, 20 ô DATES, 12 ô MONTH và 5 trường cho mỗi mốc CHECKINOUTS. Chuẩn hóa ô trống, định dạng giờ và tên nguồn APP hiển thị Đơn từ. Khớp 875/875 giá trị cả trước và sau tính lại bản sao bằng LibreOffice Calc. Kiểm tra riêng dữ liệu theo công thức công ty.

## Khôi phục Trial

Đã hoàn duyệt hai đơn và lịch 1108. Dòng QA khớp 95/95 ô ban đầu. Cả 8 trang tính khớp 6.842 ô có nội dung, trong đó 2.798 công thức, cùng giá trị lưu trong tệp. Tại lúc đối chiếu, hai đơn và lịch ở trạng thái Chờ duyệt trên Trial.
