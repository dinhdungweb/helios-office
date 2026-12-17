# AT-66 - Ký hiệu loại nghỉ (17/12/2026)

## Đối chiếu Trial (chỉ xem, không lưu)

- Cài đặt đơn từ, tab "Lý do xin nghỉ": có cột "Ký hiệu". Khi tạo mới, "Ký hiệu" là ô bắt buộc cạnh tên, gợi ý "NB".
- File tính công: tên cột là `LEAVE_TYPE_` cộng ký hiệu bỏ dấu (CÔ thành CO, ĐT thành DT). Nhãn ở MONTH là `[P] Phép năm`, ở DATES và SHIFTS chỉ là tên.

## Cách làm

- `LeaveType.symbol` tách khỏi `code`. Phần tính phép vẫn so theo `code`, nên số dư và đơn cũ không đổi.
- Migration giữ đúng ký hiệu đang hiển thị: annual P, sick Ô, unpaid SIL, maternity TS. Loại chưa có ký hiệu vẫn hiện mã viết hoa.
- Tên cũ như `LEAVE_TYPE_ANNUAL` vẫn dùng được trong công thức đã lưu. Khi xuất file, tên này được đổi sang cột mới.
- Từ chối ký hiệu cho ra tên cột trùng với ký hiệu hoặc mã của loại khác.
- Từ chối đổi ký hiệu khi còn mẫu bảng công dùng tên cột theo ký hiệu đó. Thông báo nêu tên mẫu và tên cột thay thế.

## Kiểm tra

| Việc | Kết quả |
|---|---|
| Migration trên DB QA | Đạt, 4 loại có ký hiệu như trên |
| Jest API | 2025/2025 |
| e2e | 119/119 |
| tsc API và web, ui-policy, audit strict | Đạt |
| Thêm loại với ký hiệu O trên giao diện QA | Bị từ chối, nêu trùng với Nghỉ ốm (Ô) |
| Thêm với ký hiệu CÔ, sửa thành SÔ, xoá loại thử | Đạt, có audit log |
| Xuất file tính công tháng 11/2026 trên QA | Cột ở MONTH, DATES, SHIFTS theo ký hiệu (P, O, SIL, TS, SO), nhãn MONTH `[P] Nghỉ phép năm`, tổng P bằng 1 khớp đơn đã duyệt |

Chưa kiểm tra: mở file bằng Excel, và báo lỗi đổi ký hiệu đang dùng trong công thức trên giao diện (đã có test tự động).
