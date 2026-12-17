# AT-68 · Ghi đè công thức các đại lượng nguồn

Ngày 17/12/2026, kiểm tra trên QA local. Chưa kiểm tra production.

## Đối chiếu Trial

Mở form Thêm mới bảng chấm công, chọn Thay đổi = Công thức cho từng bảng, không lưu.

- Trial cho ghi đè 81 đại lượng ở Tháng, 62 ở Ngày, 27 ở Ca, 5 ở Làm thêm.
- Chọn đại lượng thì ô Công thức được điền sẵn công thức gốc. Đại lượng nhập từ nguồn điền 0 hoặc để trống.
- Ô Kết quả chọn được số hoặc chữ ở bảng Tháng, khóa ở các bảng khác.

## Đã làm

| Bảng | Đại lượng ghi đè được thêm |
|---|---|
| DATES | MISSIONDAY, MISSION_HOUR, MISSION_MINUTE, MISSION_MONEY |
| SHIFTS | WORKHOUR_PASS, CHECKIN, CHECKOUT, TIMECHECKIN, TIMECHECKOUT, DIFFTIME_PREV, DIFFTIME_NEXT |
| MONTH | DEPARTMENT_DEEP0 đến 6, SALARY_PREMIUM, SALARY_ALLOW, SALARY_ALLOW_TAX, SALARY_ALLOW_NO_TAX, DEDUCT_PRIVATE, TAX_PERSON, mọi loại nghỉ LEAVE_TYPE_* |

- Danh sách chọn tính theo từng bảng. MISSIONDAY chỉ có ở Ngày, CHECKIN chỉ có ở Ca.
- Chọn đại lượng thì điền sẵn công thức gốc, thay nội dung ô Công thức đang có.
- Giờ chốt nhận kết quả chữ. Đại lượng bảng Tháng chọn được số hoặc chữ.
- Ghi đè ngày hoặc giờ công tác thì công công tác của ngày đã có bản ghi tính theo công thức 1Office (ví dụ `IF(MISSIONDAY>0,MISSIONDAY,0)`) và chuyển tiếp vào các tổng. Mẫu không ghi đè giữ nguyên cách tính.
- Mẫu ghi đè số lương hoặc phụ cấp được bảo vệ như mẫu có đọc lương, kể cả khi công thức là số cố định.
- Ghi đè loại nghỉ bằng tên hiện tại. Nếu công thức khác còn dùng tên cũ, hệ thống yêu cầu đổi tên trước khi lưu.

## Kết quả

- Dữ liệu thật trên QA, kỳ 11/2026, một nhân sự có hai ngày công tác. Đặt 0,5 ngày công tác cho ngày 19/11 ra 0,5 công, 4 giờ, phụ phí 100.000. Phụ cấp, lương bảo hiểm, giảm trừ, phòng ban, loại nghỉ và giờ chốt đều đổi ở mọi công thức đọc lại.
- LibreOffice tính lại 13 file, 35.580 công thức, 0 lỗi. File của mẫu ghi đè không lệch ô nào. 36 ô lệch thuộc hai ngày công tác cũ thiếu nguồn, gồm 18 ô đã biết từ AT-64, lặp lại ở mẫu gốc cùng nhân sự.
- Chrome QA: danh sách Ngày có 80 đại lượng, chọn Số phút đi muộn điền đúng công thức gốc, lưu và mở lại đúng.
- 2.064 kiểm thử API, 119 e2e, 113 kiểm thử web đạt.

## Khác Trial

- Công làm việc và Công theo ca của bảng Tháng: form Trial điền sẵn `NUMBER_WORKDAY-LEAVE_NOWORKDAY-LEAVE_P` và `NUMBER_WORKDAY+WORKDAY_HOLIDAY`, khác với Từ khóa của chính Trial (`SUM(DATES!WORKDAY)` và `SUM(SHIFTS!CAL_WORKDAY)`). Helios điền theo Từ khóa, là công thức đang tính.
- Helios có thêm một số đại lượng ghi đè được mà Trial không có, giữ nguyên.
