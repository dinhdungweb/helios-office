# CORE-29 — menu tạo nhanh theo ngữ cảnh

- Nền main fcb0804, worktree riêng `helios-office-core29`; root chỉ nhận patch chọn lọc, giữ payroll/AU/AT16 dirty khác.
- Tái hiện Safari production `/user/requests?box=all`: chỉ thấy Quyết định/Hợp đồng. Nguyên nhân: UserFrame vẫn truyền storage key sidebar cá nhân/HCNS cho menu chung sau khi sidebar đổi sang cấu hình phân hệ; alias hcns-employees của Quyết định ghi đè Hồ sơ.
- Xem trực tiếp Trial Đơn từ/Công cá nhân/Nhân sự/Chấm công quản trị/Bảng lương. Chi tiết và giới hạn ở `docs/design/quick-create-menu.md`; không ghi Trial.
- Thay nguồn menu bằng ngữ cảnh server + quyền tạo, page override chỉ được thu hẹp; bỏ đọc localStorage/event sidebar; tách alias Hồ sơ/Quyết định; remount theo ngữ cảnh/quyền; Escape trả focus. Không đổi guard/scope API hoặc thêm route.
- Impact UserFrame66caller/60flow/17module CRITICAL, UserQuickCreateMenu1caller/60flow CRITICAL; đã cảnh báo trước sửa. Root index65caller/54flow, patch cùng phạm vi.
- 10test policy đạt (chuyển phân hệ,3mụcHR,quyền chỉ xem/quản lý hợp đồng/ca/máy/lương,overridekhôngcấpthêm,null/locked); nối vào npm test để VPS chạy cùng gate.
- Safari localhost Admin: Phân ca giữ menu riêng; Nhân sự đủ3mục; chuyển Nhân sự→Đơn từ qua bảng chức năng không lẫn mục; Đơn từ mở dialog đủ11loại; Công cá nhân chỉ Đơn từ; Escape đóng/trả focus; Cấu hình giữ6mục. Admin local không gắn hồ sơ nên API không cho Tạo hộ, không đổi/gắn hồ sơ để ép menu hiện.
- Safari Công quản trị đã tải xong bảng và menu Phân ca/Máy chấm đúng ngữ cảnh.
- Web webpack build, web typecheck, lint0lỗi/81cảnhbáo có sẵn và audit strict đạt sau sửa cuối. Chưa nghiệm thu production ở mốc ghi báo cáo; main tự deploy sau push, cần chốt journal/runtime SHA và Safari production.


### Bổ sung điểm vào Nhân sự

User chỉ ra launcher Nhân sự vẫn mở Báo cáo, đã bỏ sót ở lượt trước. Trial launcher→apps/personnel hiển thị Danh sách nhân sự. Sửa ưu tiên profile list cho Admin/HR có quyền đọc hồ sơ; giữ fallbackboard cho report-only và điều kiện hiện module cũ. Sidebar Báo cáo trỏboard riêng. Safari localhost đã bấm launcher Nhân sự→Danh sách nhân sự, rồi Báo cáo→Báo cáo; không ghi nghiệp vụ. Bổ sung5test phân quyền routing vào npm test. Impact launcher3caller/175flow CRITICAL, sidebar2caller/177flow CRITICAL đã cảnh báo; không migration/API/newpermission. Chưa nghiệm thu production tại mốc ghi này.
