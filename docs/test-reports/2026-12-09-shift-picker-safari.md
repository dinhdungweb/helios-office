# AT-31 — Safari đóng danh sách ca khi bấm chuột (09/12/2026)

- Production Admin, phân ca cá nhân lặp tuần: gọi accessibility trực tiếp checkbox HC chọn được (checkbox1/chip HC), nhưng bấm tọa độ vào chữ Nghỉ tuần và ô vuông đều đóng menu, giữ HC và focus chuyển tới bảng có thể cuộn ngang. Không lưu dữ liệu nghiệp vụ.
- Nguyên nhân: Safari phát focusin vào ancestor cuộn trong chuỗi pointer trước native checkbox click; handler đóng menu trước khi onChange chạy.
- Giữ nguyên UI, API, quyền, danh mục, logic ca đặc biệt. Theo dõi pointerdown capture; nếu pointer bắt đầu trong picker thì bỏ qua focusin tạm ở ancestor, vẫn đóng khi bấm ngoài, focus sang control khác, Tab ra ngoài hoặc Escape (trả focus trigger). Cleanup listener.
- GitNexus trên main nền 235b6ef: CRITICAL, 4 direct callers, 7 luồng, 3 module, đã cảnh báo. Chỉ thay lifecycle dismiss của picker dùng chung. 6 test mới chạy trong gate UI policy (21/21), TypeScript root và ESLint tệp sửa đạt; audit strict worktree sạch 0 lỗi.
- Đối chiếu Safari Trial Admin mở /apps/timekeep-attendance-assign/add, đã xem đủ kiểu phân ca, lặp tuần và bảng ca nhóm. Thử chuyển cá nhân nhưng Safari đổi cửa sổ; chưa hoàn tất đối chiếu picker cá nhân phiên này. Bố cục không đổi.
- Chưa nghiệm thu thao tác chuột local sau sửa: đăng nhập localhost3000 trả 303, đang compile form; cửa sổ Safari được sử dụng cho luồng payroll song song nên không ghi đè. Chưa xác nhận production sau sửa.
