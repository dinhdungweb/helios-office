# Hậu kiểm công cụ Chấm công — 10/12/2026

## 10/12 — Hoàn thiện điều hướng và công cụ bảng Chấm công (AT-16/26/36/37/38)

Đã đối chiếu từng trang Trial/Admin trong Safari theo báo cáo audit, triển khai luồng tương đương bằng component Helios: bảng quản trị có chọn mẫu và lịch compact; bảng mẫu có sort/chọn cột/lọc đối tượng tại header, tìm người xem và chuyển mẫu trong báo cáo; Công ăn mở cài đặt chấm công và ghi rõ tổng trang; Tự động có lọc header/sort/chọn cột. Sort server trước phân trang, giữ scope và quyền; không thay DB/engine.

Safari QA3150/4150: sort hai mẫu theo tên hai chiều, lọc đối tượng trả 0, ẩn cột giữ khi reload; lọc Tự động HCNS trả 0, reset trả 1, ẩn chức danh; chuyển mẫu từ bảng toàn công ty/giữ tháng và tab chi tiết; tìm HL001 trong form và hủy nháp; Công ăn ba tab 1/0/1 và mở đúng trang settings. Không ghi nghiệp vụ. 1007 unit/125 suites, 107 e2e/17 suites, 33 UI policy, typecheck API/web, build API/web, lint mục tiêu và audit strict đạt. Không đóng partial; còn tách dòng/công thức mở rộng và thao tác Chốt đơn/Import/Thêm người, ngữ nghĩa cặp công ăn cần khảo sát. Chưa xác nhận production bản này. Source tại worktree helios-office-at38, không reset root dirty.

Đối chiếu ban đầu: [audit UX](2026-12-10-attendance-ux-position-audit.md). Kiểm trên QA DB clone, không ghi dữ liệu Trial/Office.
