# AT-63 - Cột có công thức trong file tính công (17/12/2026)

So tự động từng cột giữa file 1Office mẫu và file Helios. Các cột 1Office ghi công thức mà Helios ghi số nay đã có công thức:

| Sheet | Cột | Công thức |
|---|---|---|
| MONTH | DEPARTMENT_DEEP0 đến 6 | `MONTH!DEPART_DEEP0` đến 6 |
| DATES | CAL_WORKDAY_MISSION, CAL_WORKHOUR_MISSION, CAL_WORKMINUTE_MISSION | Theo MISSIONDAY, MISSION_ATTENDANCE, MISSION_HOUR, MISSION_MINUTE |
| DATES | LEAVE_TYPE_* | Thêm điều kiện `SHIFTS!IS_MAIN,1`, và có cả ở ngày đã tính công |
| SHIFTS | REAL_WORKMINUTE | `SHIFTS!WORKMINUTE` |

Số công không đổi. Helios tính công công tác theo số phút trong ca, công thức 1Office làm tròn theo nửa ngày, nên hai cách có thể lệch. Ô chỉ ghi công thức khi công thức cho đúng số trên bảng công. Ô lệch ghi số, ô chưa có dữ liệu để trống. Ngày nghỉ không có ca cũng ghi số, vì sheet SHIFTS không có dòng để cộng.

Không làm: các cột phạt ở SHIFTS (CAL_FINE_SOON, CAL_WORKDAY_LATE...). Trên 1Office đó là công thức riêng của mẫu, không phải mặc định.

## Kiểm tra

- Jest API 2028/2028, e2e 119/119, tsc và audit strict đạt.
- 11 file xuất từ dữ liệu QA, tính lại bằng LibreOffice: 30.303 công thức, 0 ô lỗi. 18 ô lệch đều do ngày 19 và 20/11 của một nhân sự: dữ liệu công tác cũ chưa tính lại nên bảng công để trống, còn bảng tính coi ô trống là 0.
- Chưa mở bằng Excel.
