# AT-22 · Bổ sung chốt Vào hoặc Ra cho ca qua đêm

Ngày 01/01/2027, đối chiếu [bảng 553 tháng 12/2026](https://trial.1office.vn/apps/timekeep-attendance-attendance?view_id=553&month=12&year=2026) trên 1Office Trial với HOFF. Hồ sơ thử QA_AT27_CTRL_1212, lịch 1109, đơn 331 và 332. Giữ nguyên quy trình hai bước và cấu hình phạt.

## Hai ca thử

Ca C từ 22:00 đến 06:00 sáng hôm sau, 480 phút theo lịch. Ngày công theo ngày bắt đầu ca, giờ chốt theo giờ Việt Nam.

| Ngày bắt đầu | Chốt gốc | Đơn bổ sung | Kết quả khi duyệt đủ |
|---|---|---|---|
| 21/12/2026 | Ra lúc 05:49 ngày 22/12 | Vào lúc 22:09 ngày 21/12 | 460 phút thực tế, muộn 9 phút, sớm 11 phút |
| 23/12/2026 | Vào lúc 22:09 ngày 23/12 | Ra lúc 05:49 ngày 24/12 | 460 phút thực tế, muộn 9 phút, sớm 11 phút |

## Kết quả Trial và HOFF

Các số dưới đây là tổng của hai ca. Cột công mặc định khớp bảng 553 ở cả 9 mốc. Cả hai đều ghi phạt 0 ₫ từ đầu tới cuối. Mẫu công ty dùng hồ sơ giả lập Nhân viên Fulltime, không có lần đi muộn nào khác trong kỳ.

| Bước | Phút thực tế | Công mặc định | Công công ty | Giờ tính công ty | Phạt công ty |
|---|---:|---:|---:|---:|---:|
| 01. Chỉ có chốt gốc | 0 | 0 | 0 | 0 | 0 ₫ |
| 02. Hai đơn chờ duyệt | 0 | 0 | 0 | 0 | 0 ₫ |
| 03. Duyệt bước đầu đơn Vào | 0 | 0 | 0 | 0 | 0 ₫ |
| 04. Duyệt đủ đơn Vào | 460 | 0,9583 | 0,98 | 7,8 | 68.000 ₫ |
| 05. Duyệt bước đầu đơn Ra | 460 | 0,9583 | 0,98 | 7,8 | 68.000 ₫ |
| 06. Duyệt đủ cả hai | 920 | 1,9166 | 1,96 | 15,6 | 136.000 ₫ |
| 07. Tính lại | 920 | 1,9166 | 1,96 | 15,6 | 136.000 ₫ |
| 08. Hoàn duyệt đơn Vào, còn đơn Ra | 460 | 0,9583 | 0,98 | 7,8 | 68.000 ₫ |
| 09. Hoàn duyệt cả hai | 0 | 0 | 0 | 0 | 0 ₫ |

Mỗi ca được duyệt đủ có 7 giờ 40 phút thực tế. Công thức công ty ghi nhận 7,8 giờ tính công và 0,98 công. Tiền phạt gồm 50.000 ₫ quên chốt, 18.000 ₫ đi muộn và 0 ₫ về sớm. Đây là kết quả riêng của hồ sơ và công thức thử. Không cộng trùng công hay phạt sang ngày 22 và 24/12.

Đã so kết quả tại 9 bước của mỗi mẫu trên 18 tệp gốc và 18 bản sao tính lại bằng LibreOffice Calc. Đã kiểm tra chốt trong CHECKINOUTS, phút thực tế tại SHIFTS, ngày ghi công tại DATES và tổng kỳ tại MONTH. Sau khi hoàn duyệt, giá trị và công thức trên cả 4 trang tính trở về mốc 01, giữ nguyên 2 chốt gốc. Đã dọn cơ sở dữ liệu tạm.

## Ngày công, giờ thực tế và ký hiệu

- Đơn 331 bổ sung Vào trên ngày 21/12. Đơn 332 dùng ngày thực tế 24/12 cho chốt Ra lúc 05:49. Cả hai dùng lý do Quên chốt vân tay, mã NO_FINGER, Phạt tiền là Không. Trình soạn Trial lặp chữ trong mô tả QA, mỗi đơn vẫn chỉ có một dòng giờ.
- Trước sửa, gửi giờ Ra ngày 24/12 làm HOFF bỏ sót ca bắt đầu ngày 23/12. Sau sửa, HOFF xác định ca trước khi kiểm tra trùng chốt, kỳ đã khóa và hạn mức. Khi có hai ca đêm liên tiếp, biểu mẫu phân biệt theo ngày bắt đầu ca. Giữ tương thích với đơn cũ đã lưu theo ngày công.
- Duyệt đủ hai bước từng đơn mới phát sinh công. Từng ca có một lần NO_FINGER. Khi cả hai được duyệt, Trial hiển thị 0,9583 IO ngày 21 và 23, ngày 24 có 0 IO. Dấu IO của ngày 24 chỉ báo có đơn. Tổng 920 phút, 15,3334 giờ sau làm tròn từng ca, 18 phút muộn và 22 phút sớm.
- Với chế độ không tách công, toàn bộ 460 phút thuộc ngày bắt đầu ca. Phần giờ thực tế theo ngày lịch trong Excel ghi 1,8497 giờ trước nửa đêm và 5,8170 giờ sáng hôm sau. Dùng mốc 23:59:59 theo nguồn giờ thực tế. Giữ công thức do doanh nghiệp thiết lập.
- Đã đối chiếu 2.404 giá trị trên 9 cặp tệp và kiểm lại 2.404 giá trị sau khi tính lại bản sao HOFF bằng Calc. Gồm 684 tại SHIFTS, 1.512 tại DATES, 108 tại MONTH, 100 tại CHECKINOUTS. So theo ngày và ca, quy đổi giờ về HH:mm ở bảng chốt, quy đồng ô trống và dùng sai số số học 0,000001. Không so ID, tên máy hay công thức nội bộ giữa hai sản phẩm.
- Tính lại bảng 553 sau duyệt, 7.074 ô gồm công thức và giá trị lưu sẵn giữ nguyên. Sau hoàn duyệt cả hai, 7.052 ô khớp mốc chỉ có lịch và hai chốt. Hoàn duyệt tiếp lịch 1109, dòng tổng hợp khớp 95/95 giá trị ban đầu. Tại thời điểm đo còn hai chốt gốc, chênh 12 ô nguồn so với trước khi thử. Ba bản ghi 331, 332, 1109 đã về Chờ duyệt. Chỉ xóa khi có xác nhận riêng.

## Kiểm tra ứng dụng

- Chrome HELIOSOFFICIAL, mở Trial, đối chiếu biểu mẫu và bảng chi tiết theo thứ tự Ngày chốt, Thời gian, Loại chốt, Ca, Lý do, Phạt tiền. Trên HOFF QA dùng thành phần thật và dữ liệu mô phỏng tại cổng 3197. Mở lại đơn Ra, kiểm tra ca CA_C, chốt gốc 22:09, thông báo ngày tính công và dữ liệu gửi đến bộ nhận thử khi lưu nháp. Khi thêm Vào rồi xóa dòng Vào, ngày đơn trở về 24/12, ngày ca vẫn là 23/12.
- Chạy riêng luồng dịch vụ của nhân viên trên PostgreSQL tạm với hai bước duyệt, tính lại, hoàn duyệt từng đơn và kiểm tra khôi phục. Bộ kiểm thử tích hợp dùng 14–17/12 để không trùng dữ liệu ca ngày, bộ so Excel dùng 21–24/12 trùng ngày trên Trial. Đọc 14 công thức của mẫu công ty để chạy lại trên hồ sơ thử. Không tạo chốt, đổi chính sách phạt hay tính lại dữ liệu nhân viên trên production.
- Kiểm thử API 3.192/3.192, e2e 165/165, web 111/111, tích hợp chấm công và phê duyệt, kiểm tra kiểu dữ liệu, biên dịch API và web, ESLint các tệp thay đổi. Không có migration.
