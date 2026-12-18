# HR-24 — Trình độ học vấn và Loại chứng chỉ trong Cài đặt hồ sơ (18/12/2026)

## Đối chiếu Trial (chỉ xem, mọi form đều HỦY BỎ)
- `settings/personnel-profile-settings-category`: các tab Trình độ học vấn, Loại chứng chỉ, Loại lao động, Thủ tục tiếp nhận, Thủ tục thôi việc, Lương tối thiểu vùng…; thanh công cụ Tạo mới | Export | Import.
- Trình độ học vấn: cột Tên trình độ học vấn, Trạng thái, Thứ tự, Nguồn, Người tạo, Ngày tạo, Người sửa, Ngày sửa. Tạo mới "Tạo mới Trình độ học vấn" nhiều dòng Trình độ*, Thứ tự*. Import: Tên trình độ học vấn*, Trạng thái, Thứ tự*.
- Loại chứng chỉ: cột Người tạo, Tên loại chứng chỉ (giờ tạo bên dưới), Trạng thái. Tạo mới "Tạo mới loại chứng chỉ" nhiều dòng. Import: Tên loại chứng chỉ*, Trạng thái.
- Menu dòng: Sửa, Trạng thái ›, Xóa, Nhân bản, Lịch sử hoạt động. Menu Import: "Import …" và "Xem lịch sử import …".
- Trang import của mọi danh mục ghi "Import nhân sự", lịch sử ghi "Lịch sử Import Nhân sự" (trang chi tiết chưa có dữ liệu để xem, dùng "Chi tiết import Nhân sự").

## Thay đổi
- Bảng `EmployeeEducationLevel` (migration `20261218120000_hr24_education_levels`, chỉ CREATE TABLE).
- API `employee-education-levels` (danh sách, tạo nhiều, sửa, xóa, lịch sử, import, lịch sử import); `employee-certificate-types` thêm tạo nhiều, xóa (chặn khi đang gắn hồ sơ), lịch sử, import.
- Web: ba tab dùng chung bảng, menu Import, trang Import/lịch sử/chi tiết, hộp thoại lịch sử; sidebar Hồ sơ nhân sự có Loại chứng chỉ, Lương tối thiểu vùng, Trình độ học vấn.
- Ô "Trình độ" trong hồ sơ lấy từ danh mục (sắp theo Thứ tự); danh mục trống thì nhập tay như trước.
- Tiêu đề trang Import Lương tối thiểu vùng đổi về chữ Trial.

## Kiểm thử QA local
| Bước | Kết quả |
|---|---|
| Tạo 2 trình độ một lần | Đạt, Người tạo/Ngày tạo có giá trị |
| Sửa Thứ tự | Người sửa/Ngày sửa cập nhật; lịch sử "đã tạo mới", "đã sửa · Đổi: Thứ tự" |
| Import 3 dòng trình độ | 2 TẠO MỚI, 1 LỖI (trùng tên / Thứ tự "x") |
| Tạo và Export loại chứng chỉ | File 3 cột Người tạo, Tên loại chứng chỉ, Trạng thái |
| Tab Lương tối thiểu vùng | Vẫn hiện đủ dữ liệu |
| Hồ sơ → Thêm bằng cấp → Trình độ | Danh sách từ danh mục |
| Jest / E2E / UI policy / audit / build web | 2.132 / 119 / 113-0 / 0 lỗi / đạt |

Còn lại thuộc mục khác: các tab Loại lao động, Thủ tục tiếp nhận, Thủ tục thôi việc của Trial; ô "Trình độ học vấn cao nhất" trong form tạo hồ sơ chưa được lưu ở API.
Dữ liệu thử để lại trên QA: các trình độ "QA HR24 …" và loại chứng chỉ "QA HR24 IELTS".
