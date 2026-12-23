# HR-41 · Import hồ sơ nhân sự · 23/12/2026

## Đối chiếu Chrome

Trên [1Office Trial](https://trial.1office.vn/apps/personnel-profile-profile/import) với quyền quản trị, vào Nhân sự → Hồ sơ nhân sự → Import. Kiểm tra tệp .xlsx, đường dẫn tải mẫu, chế độ Ghi đè trực tiếp mặc định và Import và cảnh báo, hàng 2–2, thêm dòng, tìm trường, cột A–DP, nhóm tự tạo danh mục, tám nhóm Thông tin khác, nút Cập nhật và Hủy bỏ. Không ghi dữ liệu lên Trial.

| Nội dung | Kết quả |
| --- | --- |
| Trường chính | 122 lựa chọn trên tài khoản Trial, gồm 77 trường từ Mã NS đến Cân nặng, 20 mục tiếp nhận, Hình thức lương và 24 trường tùy chỉnh riêng của đơn vị. HOFF dùng 98 trường dựng sẵn và trường tùy chỉnh đang hoạt động của đơn vị theo HR-35. |
| Mặc định | Mã NS và Họ và tên bắt buộc ghép cột. Tiếp theo là Phòng ban, Chức vụ, Vị trí và Ngày vào. Mẫu và danh sách ban đầu bổ sung trường tùy chỉnh bắt buộc. |
| Nhãn trùng | Hai mục Trình độ học vấn dùng riêng cho văn bản và danh sách bằng cấp. Mục tiếp nhận theo mã của màn hình sửa hồ sơ HOFF. |
| Thông tin khác | 48 trường trong 8 nhóm gồm gia đình và người phụ thuộc, bằng cấp, kinh nghiệm, lịch sử đảng viên, tiếp nhận, ngân hàng, giấy phép lao động và thị thực/tạm trú. |
| Quyền | Chỉ tài khoản có phạm vi quản lý phù hợp được xem hoặc ghi. Lương và hợp đồng có quyền riêng. Kiểm tra lại cả phòng ban cũ và mới, dữ liệu đã xem trước và cấu hình trường trước khi ghi. Nhật ký lưu khóa trường, không lưu số giấy tờ hoặc tiền lương. |

## Kiểm thử HOFF

- Cùng hồ sơ Chrome trên HOFF cục bộ, kiểm tra 8 nhóm, thêm Ngân hàng, xem bốn trường, chọn Số tài khoản và bỏ nhóm. Chọn file QA, thêm dòng, tìm “gioi tinh”, ghép Giới tính và Ngày sinh ở G và H, chọn Import và cảnh báo. Kết quả tạo mới 1/1, kiểm tra giá trị trả về. Phiên, lưu tệp và hàng đợi được thay thế cục bộ để cô lập môi trường. Dùng bộ xử lý import thật và PostgreSQL riêng.
- Kiểm thử tích hợp bằng `apps/api/test/hr41-profile.integration.cjs` với PostgreSQL riêng đã chạy migration. Trong `apps/api`, đặt DATABASE_URL trỏ tới 127.0.0.1 với tên DB `helios_hr41_qa_<số>` và `?schema=public`, chạy `NODE_ENV=test node -r ts-node/register/transpile-only test/hr41-profile.integration.cjs`. Chỉ dùng DB dùng một lần vì ca thử thay đổi trạng thái tài khoản QA và thêm hồ sơ.
- Xác minh đủ số trường, ghi 8 nhóm, giấy tờ mã hóa, hợp đồng, lương theo ngạch bậc, cảnh báo, cập nhật giữ dữ liệu chưa ghép, chặn trùng số giấy tờ, chặn tài khoản bị ngưng, từ chối bản xem trước cũ và hoàn tác dòng đầu khi dòng sau bị trùng mã. Kiểm tra WorkerModule khởi tạo đúng dịch vụ ghi.
- Đọc cục bộ bản xuất 1Office 43 MB, một trang tính, 271 tiêu đề. Chỉ hàng 2–10 có dữ liệu. Tên file ghi 112, thực tế 9 mã nhân sự. Tự ghép B, E, G, AF, AB, AI, C. Bản chiếu bảy cột khoảng 7 KB, đọc lại được 9 mã và tên. Dùng tệp giả để kiểm tra giá trị ở JK, số 0 đầu mã và việc loại cột, hàng không chọn. Không đưa file thật vào hệ thống hay kho mã.

## Phạm vi

HOFF mở rộng danh sách cột khi phát hiện tiêu đề sau DP. Khi tên bản xuất và số mã không khớp, người dùng cần xác nhận. File trên 24 MiB tới 80 MiB được xử lý tại trình duyệt sau xác nhận, chỉ gửi giá trị các ô đã ghép, bỏ ảnh nhúng và chặn công thức trong phần trích. Giấy tờ cần mã tệp phù hợp với hồ sơ HOFF. Hồ sơ mới cần phòng ban và ngày vào. Dùng mã nhân sự hoặc tên duy nhất cho quản lý, mã danh mục hợp lệ cho hợp đồng và lương. Các hợp đồng đã tồn tại và kỳ lương trùng ngày phải xử lý trong phân hệ tương ứng để bảo toàn lịch sử.

Phạm vi đối chiếu Trial là giao diện và hướng dẫn nhập. Chưa so sánh từng kết quả ghi của 98 trường trên Trial. Cảnh báo số dòng, trích tệp lớn và mở rộng cột sau DP được kiểm tra bằng mã đọc Excel. Chưa triển khai hoặc nhập dữ liệu công ty.
