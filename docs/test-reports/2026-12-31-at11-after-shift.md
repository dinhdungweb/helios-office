# AT-11, AT-18, AT-27 · Chấm công sau khi hết ca

## Phạm vi và cách đối chiếu

Ngày 31/12/2026, dùng Chrome HELIOSOFFICIAL mở [bảng 553 tháng 12 trên 1Office Trial](https://trial.1office.vn/apps/timekeep-attendance-attendance?view_id=553&month=12&year=2026). Chỉ phân ca cho QA_AT27_CTRL_1212 từ 21 đến 25/12/2026. Ca JGA làm từ 08h đến 17h, nghỉ 12h đến 13h, chuẩn 480 phút. Chọn Vào đầu và Ra cuối, không bắt buộc chốt giữa ca.

Đã đo trước khi thêm lịch, sau khi duyệt lịch 1105, sau 7 chốt, sau 10 chốt và khi dọn. Mỗi lượt đều đợi bảng tính xong. Kiểm tra chốt gốc, tổng hợp, phạt và tệp tính từng người. Trên HOFF, chạy cùng dữ liệu giả qua bộ tính, công thức, tệp Excel và thử lưu trên PostgreSQL tách biệt. Không sửa chính sách chấm công hoặc công thức tiền phạt của hai hệ thống.

## Kết quả theo mẫu Trial 553

Trong bảng này, cột giờ làm ghi số giờ thập phân. Mỗi hàng là một lần đo độc lập. Mẫu 553 không đặt khoản phạt tiền cho các tình huống này.

| Ngày | Các chốt theo thứ tự | Vào tính công | Ra tính công | Phút làm | Giờ làm | Công | Muộn / sớm (phút) | Tiền phạt |
|---|---|---|---|---:|---:|---:|---:|---:|
| 21/12 | Vào 08:09 | 08:09 | — | 0 | 0 | 0 | 0 / 0 | 0 ₫ |
| 21/12 | Vào 08:09, Vào 11:03 | 08:09 | — | 0 | 0 | 0 | 0 / 0 | 0 ₫ |
| 22/12 | Ra 16:49 | — | 16:49 | 0 | 0 | 0 | 0 / 0 | 0 ₫ |
| 22/12 | Ra 16:49, Ra 16:57 | — | 16:57 | 0 | 0 | 0 | 0 / 0 | 0 ₫ |
| 23/12 | Vào 14:48 | 14:48 | — | 0 | 0 | 0 | 0 / 0 | 0 ₫ |
| 24/12 | Ra 09:00 | — | 09:00 | 0 | 0 | 0 | 0 / 0 | 0 ₫ |
| 25/12 | Vào 08:09, Ra 11:30, Vào 13:30 | 08:09 | 11:30 | 201 | 3,35 | 0,4188 | 9 / 270 | 0 ₫ |
| 25/12 | Thêm Ra 16:49 | 08:09 | 16:49 | 460 | 7,6667 | 0,9583 | 9 / 11 | 0 ₫ |

Ngày 25/12 với ba chốt, 330 phút từ 11h30 đến 17h trừ 60 phút nghỉ còn 270 phút về sớm. Chốt 13h30 vẫn là lần Vào mới nhất. Trước khi hết ca, HOFF chờ chốt Ra tiếp theo. Khi đủ bốn chốt, chế độ đầu/cuối chỉ trừ giờ nghỉ quy định. Chế độ ghép từng cặp của HOFF tính riêng 201 và 199 phút, tổng 400 phút. Không dùng kết quả của ca đầu/cuối để thay cấu hình ghép cặp hoặc sửa tay của HR.

## Số lần quên chốt và tiền phạt

- Trong SHIFTS, `NO_CHECKIN`, `NO_CHECKOUT` và `NO_CHECKINOUT` báo thiếu giờ. Ngày chỉ Vào có bộ cờ 0/1/1, chỉ Ra có 1/0/1, vắng không có chốt là 1/1/1. Ngày chỉ chấm một chiều không bị tính thêm vắng cả ca.
- Trial cho `SHIFTS!NO_CHECKINOUT_NUMBER`, `DATES!NO_CHECKINOUT` và tổng tháng bằng 0 với cả hai lượt đo. HOFF mặc định đếm 0, cho phép công thức ca, ngày hoặc tháng xác định số lần. Giữ các cờ gốc để công thức riêng vẫn có thể đọc trực tiếp.
- Mẫu công ty trên HOFF có công thức phạt 50.000 ₫ với lý do `NO_FINGER`. Kiểm thử có và không có lý do này cho hai kết quả 50.000 ₫ và 0 ₫. Có thêm kiểm thử chính sách giả định phạt theo phút, không áp dụng chính sách giả định lên máy chủ.
- Excel giữ giờ Ra tính công ở SHIFTS và lượt chấm cuối ở DATES. Các công thức tổng mặc định chỉ dùng công ca lưu sẵn tổng của các ô đã làm tròn bốn chữ số như Trial. Bộ tính HOFF vẫn giữ độ chính xác để chạy công thức doanh nghiệp.

## Kiểm tra và khôi phục

- Chạy 13 trường hợp đối chiếu tại `engine/employee-days.spec.ts`. Có kiểm tra trước và sau giờ kết ca, lượt chấm cùng chiều, chỉnh tay, ghép cặp, phạt và đọc lại tệp xuất.
- Kịch bản `apps/api/test/attendance-approval.integration.cjs` dùng PostgreSQL tạm, nhập chốt lệch thứ tự đồng bộ rồi tính lại. Khớp giờ và số phút sau khi ghi, lần tính lại tiếp theo không thay đổi dòng nào. Đã xóa cơ sở dữ liệu tạm.
- Đã xóa đúng 10 chốt thử trên Trial. Tệp kiểm tra không còn chốt, đối chiếu 95 giá trị với trạng thái có lịch chưa chấm. Đã hoàn duyệt và xóa lịch 1105, tính lại riêng bảng 553 đến 100%, khớp 95/95 giá trị với trạng thái trước khi tạo lịch.
