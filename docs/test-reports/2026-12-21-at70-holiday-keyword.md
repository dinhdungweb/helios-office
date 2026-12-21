# AT-70 · Một mục "Công lễ" ở bảng Tháng

Ngày 21/12/2026. Người dùng thấy hai mục cùng tên "Công lễ" khi chọn công thức bảng Tháng, và gặp lỗi công thức phụ thuộc vòng mà không rõ dòng nào gây ra.

## Đối chiếu Trial

Mẫu thử QA_AT70_CONG_LE (ID 587), một nhân sự thử, kỳ 01/12/2026 đến 28/01/2027.

| Thử | Kết quả trên Trial |
| --- | --- |
| Tìm "Công lễ" ở bảng Tháng | Một mục, từ khóa `WORKDAY_HOLIDAY`, điền sẵn `=SUM(DATES!CAL_WORKDAY_HOLIDAY)` |
| Tháng `WORKDAY_HOLIDAY` = 7, `WORKDAY_SHIFT` = 8, rồi Tính toán | Cột con Công lễ = 7, Công ca = 8, Công công tác = 0 |
| Ngày `CAL_WORKDAY_HOLIDAY` = `IF(HOLIDAY=1,CAL_WORKDAY,0)` | Lưu được, không cảnh báo công thức vòng |

Trial không có nút xóa mẫu nên mẫu 587 đã chuyển sang Không hoạt động.

## Thay đổi

- Bộ chọn bảng Tháng ẩn `CAL_WORKDAY_SHIFT`, `CAL_WORKDAY_HOLIDAY`, `CAL_WORKDAY_MISSION` vì trùng tên với `WORKDAY_SHIFT`, `WORKDAY_HOLIDAY`, `WORKDAY_MISSION`. Dòng đã lưu với mã cũ vẫn hiện tên và vẫn tính.
- Cột con Công ca, Công lễ, Công công tác lấy theo dòng `WORKDAY_*` của mẫu. Không có dòng đó thì giữ nguồn cũ.
- Lỗi vòng ghi đủ các dòng, ví dụ `DATES!CAL_WORKDAY_HOLIDAY → DATES!CAL_WORKDAY → DATES!CAL_WORKDAY_HOLIDAY`.

## Khác Trial

- Helios vẫn chặn lưu công thức vòng. Trial cho lưu; chưa thử kết quả của Trial vào ngày lễ có đi làm.
- Helios vẫn giữ các đại lượng riêng khác ở cuối danh sách, ví dụ Giờ lễ `CAL_WORKHOUR_HOLIDAY`.

## Kiểm tra

- API 2406 ca, e2e 154 ca, web 203 ca đạt; typecheck và lint không lỗi.
- Bộ chọn thử trên Chrome bằng trang tạm chỉ chứa form công thức. Chưa thử qua trang mẫu chấm công có đăng nhập.
