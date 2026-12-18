# HR-38 · Cài đặt nhãn nhân sự — 18/12/2026

## Đối chiếu 1Office Trial (chỉ xem, không lưu)

Trang `settings/personnel-profile-settings-tag`:
- Tiêu đề thẻ "NHÃN NHÂN SỰ" viết hoa, nút dấu cộng tròn bên phải; danh sách chip có chấm màu; nút CẬP NHẬT cuối thẻ.
- Phía trên thẻ, bên phải: "Lịch sử hoạt động". Bảng lịch sử tiêu đề "Cài đặt nhãn", có nút lọc; Trial hiện "Không có lịch sử hoạt động nào".
- Dấu cộng mở "Tạo mới nhãn": ô Tên nhãn, bảng màu, HỦY BỎ / CẬP NHẬT. Đã bấm HỦY BỎ.
- Chuột phải vào chip: "Sửa nhãn", "Xóa nhãn". Đã đóng bằng Escape.

## Thay đổi

- API `GET /employee-labels/history` (từ ngày, đến ngày, tác vụ, trang): chỉ người có quyền quản lý danh mục nhãn; đọc nhật ký tạo, sửa, sắp xếp, xóa nhãn (không gồm gán nhãn cho hồ sơ), mới nhất trước, 50 dòng một trang. Dòng sửa ghi trường đổi (Tên nhãn, Màu, Trạng thái).
- Web: nút "Lịch sử hoạt động" dùng chung bảng lịch sử có lọc; tiêu đề viết hoa và nút dấu cộng tròn như Trial; dòng lịch sử có thêm chủ thể ("đã xóa nhãn …").

## Kiểm tra

- API: tsc sạch; Jest 2.122/2.122; E2E 119/119.
- Web: tsc sạch; ESLint 0 lỗi; build đạt; UI policy 113/0; `audit:features --strict` đạt.
- QA local: tạo nhãn "QA HR38 1812" → chuột phải → Xóa nhãn → Lịch sử hoạt động hiện "Admin đã xóa nhãn QA HR38 1812" và "Admin đã tạo mới nhãn QA HR38 1812". Nhãn thử đã xóa.
- Phần gán nhãn trên hồ sơ, lọc bảng công và xóa nhãn đã nghiệm thu trong các biên bản 11–12/12.

Không có migration. Chưa kiểm tra production.
