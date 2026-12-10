# AT-26/36 — Mở rộng danh mục điều kiện bảng chấm công — 10/12/2026

## Khảo sát Safari Trial

Mở đúng `trial.1office.vn/apps/timekeep-attendance-template/add`, Loại đối tượng = Danh sách, + Điều kiện. Accessibility cho thấy 126 mục; cuộn xem 26 mục cuối, gồm các trường riêng của tenant (CTV_test, Acting, talent, Lựa chọn, Doanh thu tài xế...). Menu có tìm kiếm. Thử draft Họ và tên: chứa/không chứa cụm từ. Ngày vào: bằng/trước/sau/trong khoảng; trước/hiện tại/sau hôm nay; tuần/tháng/năm trước, hiện tại, sau; có thêm dòng không áp dụng và nhãn bằng hôm nay. Không lưu Trial.

## Helios triển khai

Trước: whitelist API/DTO và UI chỉ `department`, `position`, `jobTitle`. Nay 18 trường theo loại dữ liệu:
- Văn bản: ID hồ sơ, mã NS, mã chấm công, họ và tên (chứa/không chứa, bằng/không bằng); ký tự wildcard được xử lý như chữ thường.
- Danh mục: phòng ban, khối nghiệp vụ, loại phòng ban, vị trí, chức vụ, cấp bậc, quản lý trực tiếp, trạng thái, loại lao động. Thuộc/không thuộc, trạng thái đủ bốn giá trị enum kể cả chưa phát sinh. Dùng FK và trường thật, không truy vấn hồ sơ bí mật. Bộ chọn quản lý chỉ đưa ID/tên thuộc phạm vi quyền.
- Ngày: ngày vào, ngày vào chính thức (officialStartDate, không giả thành ngày ký hợp đồng), ngày nghỉ việc, ngày tạo, ngày sửa hồ sơ. Ngày cụ thể, khoảng, tương đối trước/hôm nay/sau, 3 tuần/tháng/năm. Ngày tương đối theo calendar Việt Nam. Ngày không nhập không trở thành điều kiện; ngày tương đối không cần input. Không triển khai hai nhãn mơ hồ/trùng nghĩa Trial. Cùng ngày được giữ đủ hai đầu khoảng. Không sửa engine chấm công, payroll hay quyền truy cập.
- Giữ JSON `criteriaGroups` và ba trường legacy; `ids` chứa các giá trị theo kiểu trường, không migration. Bao gồm DTO whitelist, kiểm tra toán tử-ngữ nghĩa, query Prisma, audit lưu mẫu; dữ liệu sai không mở rộng roster. Đối tượng động vẫn chỉ quyền company. Danh sách cố định lọc preview trên people đã scope; kết quả áp thêm vào roster bằng thao tác xác nhận. Tối đa 30 điều kiện/nhóm, 20 nhóm. Menu tìm kiếm rộng và co giãn, không co về 240px.

## QA thực tế

Safari localhost:3160, API 4160, DB clone `helios_at26_form_qa_20261210`.
- Menu tìm kiếm Mã NS, Ngày vào, Trạng thái. Nhập HL-002, ngày vào trước hiện tại, chọn trạng thái Đang làm việc, trả 1 người, thêm đúng HL-002; nút disabled. Hủy draft.
- Chế độ Đối tượng, tạo mẫu QA AT26 điều kiện mở rộng 1012: Mã NS chứa HL-002 VÀ Ngày vào trước hiện tại, lưu, mở báo cáo tháng 12/2026 đúng 1 nhân sự, mở lại Sửa thấy hai điều kiện đã giữ. Không ghi dữ liệu production.
- Truy vấn read-only Prisma QA xác minh text, enum, khoảng/ngày tương đối, quan hệ lồng cấp bậc/khối nghiệp vụ âm tính, wildcard literal. Typecheck API/web; 1084 unit/131 suites; 37 UI policy (bao gồm đối chiếu tất cả field/operator UI–API); 108 e2e/17 suites (guard và DTO relative date); production Webpack build; target lint và audit strict đạt. Giữ partial, không tuyên bố tương đương 126 trường.

## Phạm vi còn lại

Danh mục Trial không chỉ là 126 trường chuẩn; gồm trường hồ sơ cá nhân, hợp đồng, địa chỉ, tài khoản, lương, sức khỏe, chứng chỉ, lịch sử, custom tenant. Cần ánh xạ đúng nguồn và quyền của Helios, ưu tiên Loại hợp đồng đang áp dụng, Nơi làm việc, phòng ban kiêm nhiệm riêng (hiện đã có tùy chọn xét kiêm nhiệm cho phòng ban), pháp nhân/thâm niên và trường tùy biến có kiểu dữ liệu. Không tạo lọc giả cho các trường chưa có nguồn/semantics, không đưa trường nhạy cảm vào tùy tiện.
