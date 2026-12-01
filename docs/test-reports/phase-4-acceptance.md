# Nghiệm thu Phase 4 — Hồ sơ mở rộng và hợp đồng

**Ngày** 01/12/2026 · **Nhánh** `feat/phase-4` · **Môi trường** Helios local, PostgreSQL và Safari. Dùng một hồ sơ nhân sự giả lập cho toàn bộ vòng đời. Trên 1Office Trial chỉ đọc form để đối chiếu.

## Kết quả

| Bước | Thao tác | Kết quả |
|---|---|---|
| Tạo hồ sơ | HCNS mở form trên Safari, chọn ngày vào, kiểm tra danh mục và lưu | Hồ sơ mới mở đúng chi tiết với trạng thái Đang làm việc |
| Lập hợp đồng | Trên Safari, để trống loại để kiểm tra lỗi, sau đó chọn loại, ngày bắt đầu và ngày kết thúc | Hợp đồng đầu liên kết đúng hồ sơ, hiệu lực 01/11–30/11/2026. API trả 409 khi tạo hợp đồng chồng ngày |
| Điều chuyển | Tạo quyết định qua API với quy trình thử, mở sơ đồ và duyệt trên Safari bằng tài khoản được giao | Người ngoài bước duyệt nhận 403. Hồ sơ đổi từ SRG sang Phòng Kế toán và ghi quyết định vào quá trình làm việc |
| Gia hạn | Từ hợp đồng cũ, mở Tạo mới trên Safari, chọn loại và phòng ban rồi lưu | Hợp đồng cũ kết thúc 30/11, hợp đồng mới bắt đầu 01/12. Bảng hồ sơ giữ đúng phòng ban của từng hợp đồng |
| Nghỉ việc | Mở modal trên Safari, thử thiếu lý do, lên lịch và hủy lịch, sau đó lên lịch lại qua API | Hủy lịch phục hồi trạng thái hồ sơ, hợp đồng và thời hạn lương. API trả 409 nếu lập lịch trùng |
| Kết thúc | Chạy bộ xử lý đến hạn chỉ với hồ sơ thử ở hai phía mốc nửa đêm giờ Việt Nam và tải lại Safari | Hồ sơ chuyển sang Đã nghỉ việc khi đến hạn. Hợp đồng mới và hồ sơ lương kết thúc vào ngày làm việc cuối. Lịch sử và audit đầy đủ |

## Lỗi tái hiện và đã sửa

| Mục | Cách tái hiện | Kết quả sau sửa |
|---|---|---|
| HR-03 | Dùng HCNS có quyền tạo hồ sơ, mở form. Yêu cầu nhóm quyền trả 403, làm trống danh mục và khóa nút lưu | Bỏ yêu cầu dữ liệu nhóm quyền khỏi form. Safari tải lại được danh mục và lưu thành công |
| HR-03, CT-03, CT-05 | Mở lịch sát thanh lưu hoặc mở dropdown dài. Trình đọc màn hình gọi các ô ngày lặp cùng tên | Dùng chế độ mở nổi của bộ chọn dùng chung. Trên Safari, lịch hiện phía trên khi thiếu chỗ, đọc được từng ngày. Các trường ngày trên form hợp đồng có tên riêng |
| HR-02, CT-05 | Điều chuyển nhân sự rồi mở Công việc & Hợp đồng trong hồ sơ | Danh sách dùng ngày và phòng ban của từng hợp đồng. Hợp đồng thử cũ hiển thị SRG, hợp đồng mới hiển thị Phòng Kế toán |
| HR-19 | Đăng nhập admin và mở quyết định điều chuyển đã áp dụng | API trả `canCancel: false` và nút Hủy đơn không còn hiện trên Safari |

Đã xác nhận lịch ngày trong modal nghỉ việc mở nổi và không đẩy form xuống. Khung chuyển tiếp duyệt hiện vẫn mở mặc định khi tài khoản được phép chuyển tiếp. Hồ sơ giả lập không có tài khoản riêng, vì vậy lượt nghiệm thu này xác nhận chuyển trạng thái và kết thúc hợp đồng/lương. Kịch bản khóa Keycloak đã được kiểm thử riêng ở Task 8. Phần hợp đồng kiểm thử thao tác lập và các mốc hiệu lực. Ký số nằm ngoài lượt nghiệm thu này.

**Kiểm tra kỹ thuật** 754 test đạt (673 unit và 81 E2E), typecheck và audit strict đạt. Lint có 0 lỗi và 84 cảnh báo có từ trước. Cả 69 migration áp thành công trên PostgreSQL mới.

## Nội dung PR

**Tiêu đề** Phase 4 — Hồ sơ mở rộng và hợp đồng lao động

- Hoàn tất 53/53 mục triển khai theo backlog. Phạm vi gồm hồ sơ và quyền dữ liệu, quyết định nhân sự, hợp đồng và Excel, lịch nghỉ việc, mã hóa và audit.
- Đã nghiệm thu vòng đời trên cùng hồ sơ. Quyết định được duyệt trong engine thật. PostgreSQL và Safari xác nhận các thay đổi nghiệp vụ và giao diện.
- Triển khai trên DB thật cần sao lưu, áp các migration và thử `migrate:profile-data -- --dry-run` trên bản sao DB trước khi chuyển dữ liệu. Cấu hình khóa theo [thiết kế CORE-21](../design/employee-profile-contract.md#65-xoay-khóa).
