# AT-70 · Chọn đại lượng trên mẫu chấm công

Ngày 18/12/2026, Chrome HELIOSOFFICIAL, vai trò Admin. Từ [Thêm mới trên Trial](https://trial.1office.vn/apps/timekeep-attendance-template/add) và [mẫu Helios trên QA](http://localhost:3150/user/attendance/timesheet/boards?new=1), chọn Công thức chấm công, chọn Bảng rồi chọn Thay đổi → Công thức. Chỉ thao tác trên bản nháp, không lưu.

## Kết quả đối chiếu

Trial cho chọn 27 đại lượng Ca, 62 Ngày, 5 Làm thêm, 64 Tháng cố định và 17 loại nghỉ theo cấu hình. Đã chọn lần lượt các mục và đọc mã cùng giá trị trên form. Giữ các mục riêng của Helios phía sau. Loại nghỉ đi theo danh mục được API cấp, không sao chép danh mục Trial. Dữ liệu nguồn có thể là 0 hoặc để trống. Nếu để trống, người lập mẫu cần nhập giá trị trước khi lưu.

| Bảng | Mục | Gợi ý khi chọn theo Trial |
| --- | --- | --- |
| SHIFTS | CAL_MEALDAY | `=IF(TOTAL_HOUR>=8,1,0)` |
| SHIFTS | CAL_FINE_LATE | `=IF(LATE_MINUTE>15,50000,0)` |
| SHIFTS | CAL_FINE_SOON | `=IF(SOON_MINUTE>15,50000,0)` |
| DATES | NO_CHECKINOUT | `0` |
| DATES | CAL_MEALDAY | `=SUMIFS(SHIFTS!CAL_MEALDAY,SHIFTS!DATE,DATE)` |
| MONTH | WORKDAY_SHIFT | `=NUMBER_WORKDAY+WORKDAY_HOLIDAY` |
| MONTH | CAL_WORKDAY | `=NUMBER_WORKDAY-LEAVE_NOWORKDAY-LEAVE_P` |
| OVERTIMES | CAL_WORKDAY | `=ROUND(IF(HOLIDAY=1,WORKHOUR/8*3,IF(LEAVEDAY=1,WORKHOUR/8*2,WORKHOUR/8*1.5)),3)` |

Các mức phạt và hệ số là gợi ý từ Trial. Công thức chỉ vào bản nháp khi chọn mục. Chưa lưu thì không thay đổi cách tính. Giữ nguyên từ điển và bộ tính. Khi đổi bảng Helios xóa mục cũ để tránh áp dụng sai bảng. Mở bộ chọn rồi Escape giữ nguyên giá trị vừa sửa. Mã WORKHOUR_DAY có công thức tổng ở Ngày, ở Ca là đầu vào riêng của Helios với gợi ý 0.

## Kiểm tra

- Chrome QA đã thử cả 8 mục trên, tìm theo mã, tên tiếng Việt có và không dấu, trạng thái trống, mũi tên, Enter, Escape, chuột, xóa, đổi bảng và thêm dòng. “di muon” ra 4 kết quả giống Trial. Bộ chọn hiện thêm mã dưới tên để phân biệt nhãn trùng.
- Thử tạo dòng từ danh mục tĩnh của API. 221 công thức không rỗng đều qua kiểm tra bản nháp và biên dịch trên bộ tính. 15 mục còn lại là nguồn trống. Thử biên dịch chung 8 gợi ý đạt.
- 116 kiểm thử web đạt, typecheck web và lint các tệp đã sửa đạt. Không sửa schema, API, phân quyền, mẫu đang lưu hay bước tính lại.
