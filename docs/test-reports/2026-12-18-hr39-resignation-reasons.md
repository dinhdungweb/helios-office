# HR-39 — Lý do thôi việc theo danh mục, đóng mục (18/12/2026)

## Đối chiếu Trial (chỉ xem)
- Hồ sơ nghỉ tạm thời (Nguyễn Sang): menu chuột phải → Cập nhật trạng thái hồ sơ; nút Trạng thái trên trang hồ sơ. Hộp thoại gồm Trạng thái*, Từ ngày*, Đến ngày, "Đóng tài khoản của hồ sơ nhân sự này". Không có nút hủy lịch riêng; đã bấm HỦY BỎ.
- `apps/approval-resign-resign/add`: Lý do thôi việc* là ô chọn từ danh mục (có ô tìm kiếm), Ngày nộp đơn, Ngày làm việc cuối (khóa, = Ngày thôi việc − 1), Ngày thôi việc*, Mô tả*, Đính kèm, Đối tượng liên quan. Đã bấm HỦY BỎ, không lưu.

## Thay đổi
- API: `GET /attendance-requests/options` trả thêm `resignationReasons` (lý do đang dùng, áp dụng cho người làm đơn: tài khoản được chọn, hoặc khớp phòng ban + vị trí; để trống là áp dụng tất cả).
- Đơn thôi việc lưu `reasonId`; chặn lý do ngoài phạm vi hoặc ngừng dùng; danh mục có lý do phù hợp thì bắt buộc chọn; danh mục trống vẫn cho nhập tay.
- Web: bỏ 5 lý do gắn cứng trong form, lấy từ danh mục.

## Kiểm thử QA local
| Bước | Kết quả |
|---|---|
| Thêm 2 lý do thử: "QA HR39 Thay đổi công ty" (chung), "QA HR39 Chỉ phòng khác" (phòng SRG) | Form chỉ hiện lý do chung |
| Lưu nháp TV-2026-000065 | Chi tiết hiện Lý do "QA HR39 Thay đổi công ty" |
| Mở lại Sửa | Giữ đúng lý do và mô tả |
| Unit test (lý do ngoài phạm vi, ngừng dùng, bắt chọn, lưu tên + id) | Đạt |
| Jest / E2E / UI policy / audit / build web | 2.126 / 119 / 113-0 / 0 lỗi / đạt |

Dữ liệu thử để lại trên QA: hai lý do QA HR39 và nháp TV-2026-000065.
