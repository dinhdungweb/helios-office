# AT-22, AT-27, LV-17 · Lượt ra giữa ca khi đơn vắng yêu cầu chốt

## Thử trên 1Office Trial

Ngày 21/12/2026, Chrome HELIOSOFFICIAL, [bảng QA 552](https://trial.1office.vn/apps/timekeep-attendance-attendance?view_id=552&month=12&year=2026), [phân ca 1095](https://trial.1office.vn/apps/timekeep-attendance-assign/view?ID=1095), [đơn 341](https://trial.1office.vn/apps/approval-absence-absence/view?ID=341). Dùng một nhân sự QA có sẵn. Luồng nhân bản đơn báo TAH1 đã chốt. Không mở khóa. Dùng Tạo hộ đơn từ, chọn lại nhân sự QA. Cả ba dòng ghi Nghỉ về sớm, Tính công Không, Yêu cầu chốt Có. Trước khi duyệt xong, mỗi ngày 1 công. Sau hai bước duyệt, tính lại riêng nhân sự, kiểm tra Tổng hợp, Chốt vân tay và Tiến trình tính công.

Ca hành chính 08h30–18h, nghỉ 12h30–14h, chuẩn 480 phút. Chốt đầu ngày 08h30 Vào. Cột cuối là kết quả ghi nhận trên bảng sau tính toán.

| Ngày tháng 12 | Đơn từ 14h đến | Lượt giữa ca | Ra cuối | Công |
| --- | --- | --- | --- | ---: |
| 01 | 15h | Không | 18h | 0,375 |
| 02 | 15h | Vào 15h | 18h | 0,375 |
| 03 | 15h30 | Không | 18h hoặc 19h18 | 0,3125 |
| 01 | 15h | Ra 12h30 | 18h | 0,875 |
| 02 | 15h | Ra 12h30, Vào 15h | 18h | 0,875 |
| 03 | 15h30 | Ra 14h | 18h | 0,8125 |
| 01 | 15h | Vào 14h | 18h | 0,375 |
| 02 | 15h | Vào 12h30, Vào 15h | 18h | 0,375 |
| 03 | 15h30 | Ra 15h30 | 18h | 0,8125 |
| 01 | 15h | Ra 12h | 18h | 0,8125 |
| 02 | 15h | Vào 15h hoặc 15h15 | 19h18 | 0,375 |
| 01 | 15h | Ra 15h01 | 18h | 0,875 |
| 03 | 15h30 | Ra 16h30 | 19h18 | 0,8125 |

Đã để lại ca và đơn QA với hai ngày đầu như hai dòng đầu, ngày thứ ba ra 19h18. Bảng tính xong 100%. Trường hợp [đơn 340 không yêu cầu chốt](2026-12-21-at22-27-break.md) vẫn giữ giờ sáng.

## Áp dụng vào Helios

Giới hạn cho một ca cố định trong ngày, ghép lượt đầu và cuối, một đơn không tính công yêu cầu chốt bắt đầu đúng cuối giờ nghỉ, kết thúc trước cuối ca. Có chấm trước giờ nghỉ và sau khi hết đơn. Nếu thiếu lượt Ra ở giữa, bỏ khoảng làm trước giờ nghỉ. Nếu có, tính đến lượt Ra giữa ca cuối cùng, tối đa đến giờ nghỉ. Chỉ loại khoảng thiếu xác nhận khỏi thời gian làm trong ca. Giữ nguyên hai mốc đầu cuối, giờ ngoài ca, thời lượng đơn và cách tính muộn/sớm. Không tự suy chiều cho lượt giữa bị thiếu nhãn. Giữ logic hiện có cho cài đặt tính muộn/sớm theo chấm thật, nhiều ca, nhiều đơn, tự động, làm việc theo nhiều khung, giải trình và điều chỉnh HR. Chưa xác minh các tổ hợp đó trên Trial trong lần này.

## Kiểm tra hồi quy

So phiên bản a771973 và mã mới trên cùng 2.434 ngày có ca của tháng 11. Dùng [phương pháp đối chiếu](2026-12-21-at27-61-precision.md) với giả định đơn Việc cá nhân không lương, bật yêu cầu chốt cho đơn vắng, không bù muộn theo tiền phạt. Chỉ hai ngày thay đổi. L34 từ 390 xuống 150 phút, công thức từ 0,81 về 0,31. X127 từ 419 xuống 180 phút, từ 0,87 về 0,38. Đây là kết quả khớp có điều kiện vì file đơn không có cờ chốt. 2.432 ngày còn lại giữ nguyên kết quả so với bản trước, chưa thể suy ra tất cả đều khớp 1Office.

Tám trường hợp kiểm thử mới thất bại trước sửa. Sau sửa 109 kiểm thử theo ngày và 2.425 kiểm thử API trong 266 bộ đều đạt. Đã kiểm tra kiểu và ESLint cho mã sửa. Không sửa giao diện, dữ liệu công ty, công thức tùy chỉnh hay tính lại kỳ thật.

Kiểm tra trước khi đẩy lên main sau khi đồng bộ với 61ed1fc gồm 2.433 kiểm thử API trong 267 bộ, kiểm tra kiểu, ESLint và audit tính năng ở chế độ strict. Tất cả đều đạt.
