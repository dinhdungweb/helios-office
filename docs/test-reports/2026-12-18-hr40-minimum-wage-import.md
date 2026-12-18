# HR-40 — Export / Import lương tối thiểu vùng (18/12/2026)

## Đối chiếu Trial (chỉ xem)
- `settings/personnel-profile-settings-category?name=salary_areas`: thanh công cụ Tạo mới | Export | Import.
- Menu Import: "Import lương tối thiểu vùng", "Xem lịch sử import lương tối thiểu vùng".
- Form Import: Chú ý…, Đính kèm file excel .xlsx, Thông tin hàng, cột (Từ hàng 2, Đến hàng), ánh xạ Trường/Cột; trường Tiêu đề*, Số tiền*, Trạng thái; CẬP NHẬT / HỦY BỎ.
- Đã bấm HỦY BỎ/Escape, không lưu, không upload, không export trên Trial.

## Thay đổi
- API `POST /employee-minimum-wage-regions/import`, `GET /employee-minimum-wage-regions/import-history` (chỉ người quản lý danh mục; khoá advisory; audit từng dòng tạo và lần import).
- Web: Export (xlsx 4 cột Người tạo/Tiêu đề/Số tiền/Trạng thái), menu Import, trang `/admin/settings/minimum-wage-regions/import` (import, lịch sử, chi tiết).

## Kiểm thử QA local
| Bước | Kết quả |
|---|---|
| Import file 3 dòng (A 4.960.000 Hoạt động; B 4410000 Không hoạt động; A "abc") | 2 TẠO MỚI, 1 LỖI "Số tiền không hợp lệ." |
| Lịch sử import | 1 dòng 2/3, Kết thúc, 100% |
| Danh sách | 2 vùng mới, trạng thái đúng |
| Export | File có đúng 2 dòng, số tiền dạng số |
| Unit test service | 15/15 |
| Jest toàn bộ / E2E / UI policy / audit / build web | 2.125 / 119 / 113-0 / 0 lỗi / đạt |

Dữ liệu thử để lại trên QA: "QA HR40 Vùng A", "QA HR40 Vùng B".
