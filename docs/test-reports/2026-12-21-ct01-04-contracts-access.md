# CT-01 đến CT-04 · Hợp đồng lao động · 21/12/2026

## Đối chiếu trên trình duyệt

Mở Trial và Helios QA trong Chrome HELIOSOFFICIAL. Dùng phiên trình duyệt riêng với QA 13155 trên Trial để giữ phiên quản trị. Kịch bản tạo chỉ dùng nhân sự thử, không ký, không gửi email và không nhập lương.

| Màn hình | Trial | Helios QA |
| --- | --- | --- |
| Danh sách | 2.834 dòng trước thử. Menu chuột phải ba nhóm và Tùy chỉnh. Chọn cột mở bảng bên trái 360 px. Hợp đồng tạo trực tiếp hiển thị Đã duyệt. | Tìm không dấu, bật Giờ làm việc, tải lại giữ cột, thấy 40 sau sửa. Xem nhanh mở đúng bản ghi. Đã duyệt cho bản lưu trực tiếp có sự kiện tạo, chú thích giải thích nguồn, không sinh lượt duyệt giả. |
| Thêm | QA_AT26_IMPORT_1212_B, mã tự sinh theo chính sách Trial, loại một năm từ 21/12/2026 đến 20/12/2027, giấy ủy quyền thử. | QA_CT_BASE, mã QA-CT-2112-10 nhập tay theo chính sách QA. Cùng thời hạn và giá trị giấy ủy quyền. Kiểm tra thêm năm nhuận và tháng ngắn bằng test. |
| Sửa | Sửa giờ làm việc thành 40 và kiểm tra lại. | Sửa từ Chi tiết, mở lại đọc được 40 và giá trị giấy ủy quyền. |
| Chi tiết | Mã 7319. Một dòng khoảng hiệu lực, lương rỗng, Liên quan trên Thảo luận. Có lịch sử tạo và sửa. | Kiểm tra các giá trị tương ứng, lưu ẩn Nhân bản, tải lại và khôi phục mặc định. Thử năm tỷ lệ lưới, chuyển Liên quan sang cột 3, thêm Trường tùy biến, lưu, tải lại, khôi phục và hủy. |
| Quyền | BASIC bị từ chối cả bốn URL. Khóa lại 13155 sau khi thử, không đổi nhóm quyền. Trang đối soát vẫn dự kiến 0. | Tài khoản thường không có quyền bị chặn cả bốn URL với mã hợp đồng tồn tại. Không hiện mã và không có ô nhập. Các quyền xem, quản lý, phạm vi phòng ban được thử thêm bằng test tự động. |
| Xóa | Thử Hủy, sau đó xác nhận xóa riêng 7319 theo cho phép. Danh sách về 2.834, tìm mã không còn bản ghi. | Hủy trên chi tiết giữ dữ liệu. Xóa bản mẫu tái tạo được QA_CT_EXPIRED qua menu hàng, còn đúng 1 bản. Xác nhận 274 × 134 px. Dừng môi trường tách biệt sau kiểm tra. |

## Giới hạn và khác biệt

- Danh sách có 36 cột. Các trường mở rộng của công ty và toàn bộ khoản lương động trên Trial chưa được ánh xạ. Tùy chỉnh lưu theo tài khoản trong trình duyệt.
- Năm bố cục cột cơ bản, chưa có sáu bố cục thống kê ghép, widget thống kê hoặc chia sẻ cấu hình giữa thiết bị. Thêm mã hợp đồng trong xác nhận xóa để nhận diện chính xác.
- Chặn xóa khi khác phiên bản, ngoài phạm vi, có ngày ký, lương, liên kết gia hạn, thanh lý, tài liệu, phụ lục, thảo luận hoặc quy trình duyệt. Ghi audit cùng giao dịch. Không thay đổi bộ đếm mã.
- Chưa có bản nháp riêng. Chưa chạy toàn bộ quy trình duyệt nhiều cấp bằng nhiều người trên Trial. Ký số và 1AI giữ chưa kết nối theo yêu cầu.
- Chưa thực hiện thao tác ghi trên production. Không có migration mới.

## Kiểm thử

API contracts, salary-profiles, approvals 289/289. Web hợp đồng và lương 62/62. UI policy 202/202. ESLint các tệp thay đổi, kiểm tra kiểu, build API và build Web webpack đều đạt.

## Hậu kiểm production b9ec81e

Ngày 21/12/2026, sau khi xác nhận web, API và worker đều dùng b9ec81e có chứa 294550a, đã tải lại bốn màn hình trong Chrome HELIOSOFFICIAL ở 1.920 × 791 px. Dữ liệu production vẫn là ba hợp đồng, không có mã thử. Các kiểm tra sau phát hành không lưu biểu mẫu hay thay đổi hợp đồng trên production.

- Danh sách Tất cả, Hết hiệu lực, Loại Hợp đồng có lần lượt 17, 10 và 13 cột dữ liệu giống mẫu. Vị trí ngang và độ rộng từng cột khớp Trial. Trình chọn rộng 360 px, tìm không dấu, 36 trường. Xem nhanh từ menu hàng mở được bản ghi tương ứng.
- Thêm mới, chọn nhân sự điền 21/12/2026. Đổi loại 12 tháng, 6 tháng, không xác định thời hạn lần lượt cho 20/12/2027, 20/06/2027, trống. Tải lại form để bỏ thay đổi.
- Sửa, trường nhân sự có giá trị, chỉ đọc. Nút cập nhật cả hai form vẫn ở x=102, y=743. Ký số vô hiệu hóa.
- Chi tiết, kiểm tra thứ tự Liên quan, Thảo luận, Đính kèm. Mở Lịch sử hoạt động từ menu. Mở năm bố cục sau đó hủy.
- Tiêu đề trên b9ec81e cao 45 px so với 44,5 px trên Trial, làm hàng dữ liệu đầu bắt đầu ở y=218 thay vì 217,5. Chỉnh riêng chiều cao phần đầu bảng cho ba thẻ.
