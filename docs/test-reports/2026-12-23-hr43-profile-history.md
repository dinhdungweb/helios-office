# HR-43 · Nhập bổ sung hồ sơ từ 1Office

Ngày 23/12/2026, đối chiếu trong Chrome HELIOSOFFICIAL trên [Trial](https://trial.1office.vn/apps/personnel-profile-profile/import) và HOFF cục bộ. Phạm vi là đọc file xuất, ghép cột, bổ sung hồ sơ và tra cứu lại. Chưa phát hành hay ghi lên production.

## Đối chiếu

| Nhóm | Quan sát trên Trial | Cách HOFF xử lý |
| --- | --- | --- |
| Danh xưng | Chưa thấy trường riêng trong màn sửa và danh sách import chuẩn | Bổ sung trường riêng ở Sơ yếu lý lịch và khi sửa hồ sơ |
| Thường trú | Có số nhà, đường và một ô địa bàn gộp | Giữ hai ô cũ, bổ sung mã phường xã, phường xã, tỉnh và địa chỉ đầy đủ. Giữ số 0 đầu mã dạng văn bản |
| Kiêm nhiệm | Menu mở rộng có Thêm kiêm nhiệm, ngày bắt đầu và kết thúc, phòng ban, vị trí, chức vụ và quyền nhân sự | Hiển thị từng cột ở Công việc & Hợp đồng, giữ cả đơn vị cấp trên và quyền ghi trên file. Không cấp quyền hay tạo phân công tính lương |
| Bảo hiểm | Bảo hiểm & Phúc lợi trên hồ sơ Trial được xem báo chưa có hồ sơ bảo hiểm | Đọc từ tháng, lý do và mức đóng theo file. Giữ nguyên các mốc thai sản và phân biệt trống với 0. Chưa xác minh giao diện Trial khi đã có dữ liệu |
| Phụ cấp | Lương → Lương chính có lịch sử theo ngày, ghi chú và số tiền. Đặt 0 khi ngừng áp dụng | Lương & Phụ cấp hiển thị từng kỳ, tên khoản kể cả Phụ cấp Quản lý, số tiền và ghi chú. Không ghi đè bảng lương đang áp dụng |
| Thôi việc và quay lại | Trạng thái có Nghỉ việc và Nghỉ tạm thời, import chuẩn có ngày nghỉ việc | Tách ngày nộp đơn, ngày nghỉ và ngày trở lại ở Quá trình làm việc. Không chuyển trạng thái người đang làm việc |
| Tên hợp đồng | Công việc & Hợp đồng có tên đang áp dụng. Chi tiết hợp đồng tách tên, mã và hình thức | Tra theo mã trong hợp đồng của đúng nhân sự, lưu tên riêng trên hợp đồng active. Tên trống giữ nguyên, có tên nhưng thiếu hoặc sai mã thì chặn |

Trial có 98 trường chuẩn. HOFF thêm 12 trường để đọc file xuất, dùng lại Mã NS, Họ và tên và Mã hợp đồng đang áp dụng. Tùy chọn bổ sung và bảng tra cứu lịch sử là phần mở rộng trong HOFF. Chỉnh sửa trực tiếp lịch sử, chuyển trạng thái, phân quyền và tính lương từ các mốc cũ nằm ngoài luồng nhập này.

## Cách dùng sau khi phát hành

1. Mở Nhân sự → Hồ sơ nhân sự → Import và chọn file gốc. Đối chiếu số dòng có mã với số ghi trên tên file.
2. Chọn **Bổ sung từ file 1Office**. HOFF chỉ gợi ý tiêu đề khớp duy nhất theo quyền. Xem lại các cột và khoảng dòng trước khi cập nhật.
3. Kiểm tra bản xem trước ở chế độ Import và cảnh báo. Không tự tạo danh mục, hồ sơ hay hợp đồng. Hệ thống từ chối tên trống, sai người, mốc trùng khác nội dung hoặc thiếu quyền. Số tiền lịch sử được ẩn khi xem trước.
4. Sau khi xác nhận, kiểm tra Sơ yếu lý lịch, Công việc & Hợp đồng, Bảo hiểm & Phúc lợi, Lương & Phụ cấp. Lịch sử nhạy cảm được mã hóa, có giới hạn quyền và nhật ký đọc. Nhập lại dữ liệu giống hệt không thêm dòng hoặc cập nhật thừa.

## Kết quả QA

- Đọc cục bộ 9 dòng bằng bộ đọc Excel và lập kế hoạch lịch sử trong bộ nhớ. Nhận 15 cột, 14 mốc bảo hiểm, 72 khoản phụ cấp ở 31 kỳ theo từng hồ sơ, 1 lượt kiêm nhiệm, 5 sự kiện việc làm. Không sao chép thông tin cá nhân vào mã nguồn. Chưa kiểm tra khớp mã hợp đồng trên production.
- Chrome cục bộ dùng phiên QA và bộ định tuyến chỉ đọc gọi controller lịch sử thật với PostgreSQL. Kiểm tra file giả lập, 15 cột, khóa ghi đè và tạo danh mục, các tab hồ sơ và số 0. Bộ định tuyến thử chưa phục vụ danh sách hợp đồng và dòng thời gian cũ nên hai khối này báo không tải được. Không xác nhận import qua trình duyệt. Kiểm thử ghi riêng bằng handler.
- PostgreSQL thử nghiệm đã áp dụng 20261223160000_hr43_profile_history. HR-41 và HR-43 qua kiểm tra nhập, quyền, tên hợp đồng trống hoặc sai mã, trùng dữ liệu, xung đột và đọc lại. HR-42 qua PostgreSQL và MinIO với 100 MiB, 13 phần, ảnh chồng, hoàn tác và ô trống.
- 590 bài trong 79 bộ Jest liên quan đều đạt. Kiểm tra kiểu API và web, ESLint các tệp TS và TSX thay đổi, git diff --check đều đạt. GitNexus đánh giá tổng thay đổi ở mức critical khi rà soát các tệp đã được Git theo dõi, gồm cả luồng dùng chung của màn sửa hồ sơ. Kiểm tra riêng các tệp mới.
- Khi phát hành, chạy migration trước và đồng bộ API, worker, web. Xem trước lại các lô đã mở từ bản cũ trước khi xác nhận. Kiểm tra trước bằng hồ sơ QA trên môi trường đầy đủ.
