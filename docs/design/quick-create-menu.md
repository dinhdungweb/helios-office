# CORE-29 — quy tắc menu tạo nhanh

## Ngữ cảnh và mục tiêu

Menu dấu cộng phải lấy từ trang/phân hệ hiện tại và quyền tạo của tài khoản đang hoạt động. Không lấy nội dung hay thứ tự từ tùy chỉnh thanh bên trong localStorage. Trang được phép thu hẹp menu, không mở thêm quyền hoặc mục của phân hệ khác.

Đối chiếu trực tiếp Safari Trial08/12/2026, tài khoản Lê Việt Thắng, không ghi dữ liệu:

| Ngữ cảnh | Menu quan sát trên Trial |
|---|---|
| Đơn từ, kể cả điểm vào cá nhân | Đơn từ; Tạo hộ đơn từ |
| Nhân sự | Hồ sơ nhân sự; Hợp đồng lao động; Quyết định |
| Công cá nhân | Đơn từ |
| Chấm công quản trị | Bảng chấm công; Tự động chấm công; Phân ca; Máy chấm công; Quản lý ngày nghỉ; Bảng tổng hợp nghỉ bù |
| Bảng lương | Loại bảng lương; Sản phẩm khoán |

Điểm vào **Nhân sự** trong bảng chức năng phải ưu tiên danh sách hồ sơ cho Admin/người được đọc hồ sơ. Người chỉ được xem báo cáo giữ trang báo cáo được phép. Liên kết **Báo cáo** ở thanh bên phải có đích riêng, không dùng chung URL với điểm vào phân hệ.

## Tokens và nền tảng

Dùng các lớp chung `user-quick-create-*`, typography/spacing/focus hiện có. Không đổi màu, khoảng cách hoặc thiết kế popup trong bản sửa ngữ cảnh.

## Quy tắc component

- Menu phải được tính ở server bằng account hiện tại, không dùng quyền lưu phía trình duyệt. Thứ tự theo cấu hình ngữ cảnh, không theo sidebar đã kéo thả.
- Hồ sơ và Quyết định phải có khóa riêng, không ghi đè nhau.
- Quyền tạo Hồ sơ/Quyết định: `employees.department.manage`; Hợp đồng thêm `permission.hrm-contracts.manage`; Phân ca: `permission.attendance-timesheets.manage`; Máy chấm: `attendance.device.manage`; Lương: `permission.payroll.manage`. System admin được xử lý theo cơ chế bypass hiện hữu.
- Tạo hộ phải được API `creation-targets` chấp nhận, có loại đơn được phép. API hiện yêu cầu tài khoản gắn hồ sơ và có quyền trong phạm vi; admin chưa gắn hồ sơ cũng không được tự bỏ điều kiện này.
- Đổi ngữ cảnh hoặc tập quyền phải khởi tạo lại menu, không giữ nhóm đang mở của trang cũ. Không có tác vụ được phép thì không hiện nút nghiệp vụ rỗng. Cấu hình quản trị có nhóm riêng.
- Hover/focus dùng style chung; click/touch mở menu, chọn Đơn từ mở hộp chọn loại; mục không đủ quyền bị loại; lúc chờ hoặc lỗi kiểm tra quyền Tạo hộ thì chưa hiện mục đó. Chuỗi dài/overflow và responsive tiếp tục dùng component chung.

## Khả năng truy cập

Nút phải có tên, `aria-haspopup`/`aria-expanded`; mở menu focus mục đầu; Escape phải đóng và đưa focus về nút; chọn nhóm đơn phải mở dialog đúng nhãn. Không dùng menu làm cơ chế bảo vệ API.

## Nội dung

Giữ đúng nhãn quan sát được, ví dụ “Hồ sơ nhân sự”, “Hợp đồng lao động”, “Quyết định”; không đổi thành tên quyền hoặc nhãn kỹ thuật.

## Cách làm cần tránh và giới hạn

Không dùng chung storage key toàn cục, không suy quyền tạo từ quyền xem, không dùng Map có alias trùng. Không thêm link giả cho chức năng chưa có form tạo thật. Bản sửa này nối đúng ngữ cảnh cho các tác vụ đã có; menu Công quản trị và Lương chưa đủ toàn bộ lựa chọn Trial (Công còn4điểm tạo, Lương còn điểm vào tạo Sản phẩm khoán từ menu chung). Nút chuyên biệt của Máy chấm/Phân ca và các trang chủ động ẩn menu vẫn giữ nguyên. CORE-29 giữ partial.

## Kiểm tra

10 ca UI policy phải đạt qua `npm run test:ui-policy` (đã nối vào npm test); có hồi quy đổi phân hệ, tài khoản chỉ xem, override sai ngữ cảnh và account không hoạt động. Safari phải kiểm tra menu Nhân sự/Đơn từ/Công cá nhân, điểm vào chọn loại đơn, điều hướng qua bảng chức năng, Escape/focus và Cấu hình riêng. Các ca đọc không được ghi hồ sơ/đơn hoặc thay quyền.
