# LV-36 - Trang Lý do xin nghỉ theo khung 1Office (17/12/2026)

Đối chiếu Trial: Cài đặt, Đơn từ, Danh mục, tab "Lý do xin nghỉ" (chỉ xem, form đã hủy).

## Đã giống

- Khung cài đặt có menu trái, tab danh mục, nút Tạo mới, bảng có ô chọn, nhãn trạng thái màu, chân trang đếm bản ghi.
- Menu chuột phải: Sửa, Xóa, Nhân bản, Lịch sử hoạt động. Xóa có hỏi xác nhận.
- Form dạng hộp thoại, thứ tự ô theo mẫu. Không còn phải nhập mã: hệ thống tự sinh từ ký hiệu.

## Khác mẫu, có chủ ý

- Giữ bốn trường riêng đang dùng khi duyệt đơn: Trừ quỹ phép, Nghỉ tối thiểu, Áp dụng cho (giới tính), Khi thử việc.
- "Tối đa" tính theo đơn, mẫu tính theo tuần, tháng, quý, năm.

## Chưa có, tách sang LV-37

Được tạo trước (ngày), Tối đa theo tuần, tháng, quý, năm, Phòng ban, Vị trí và Người áp dụng, Dùng hết phép năm trước, Mô tả, Người tạo, Người cập nhật. Các trường này phải có kiểm tra khi tạo đơn, nên chưa đưa ô trống lên form.

## Kiểm tra trên QA

Tạo loại thử không nhập mã, sửa ký hiệu trùng (bị từ chối), sửa ký hiệu hợp lệ, xem lịch sử, tìm kiếm, xóa qua hộp xác nhận: đạt. Nhân bản và màn hình hẹp chưa thử.
