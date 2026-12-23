# HR-42 · Import Excel 100 MB và ảnh hồ sơ

## Cách nhập

Vào Nhân sự → Hồ sơ nhân sự → Import. Chọn file .xlsx tối đa 100 MiB (104.857.600 byte). HOFF gửi nguyên file hồ sơ đến kho lưu trữ, kể cả cột và ảnh không chọn. Chỉ dữ liệu trong khoảng hàng và các cột đã ghép ở trang tính đầu tiên được ghi vào hồ sơ.

1. Kiểm tra số mã nhân sự, hàng đầu và cuối. Bản xuất có tên theo mẫu số bản ghi của 1Office sẽ báo nếu số dòng có mã khác tên file.
2. Khi nhận diện được Mã NS và Họ và tên, HOFF tự ghép các cột ảnh có tiêu đề duy nhất khớp mẫu cùng số giấy tờ liên quan. Kiểm tra lại cột, nhất là ảnh đại diện, hộ chiếu và hai mặt CCCD. Nếu thêm thủ công, chọn trường ảnh và cột chứa góc trên bên trái của ảnh.
3. Đặt một ảnh trong mỗi ô tương ứng. Nếu một ô có nhiều ảnh, tách ảnh về đúng hàng trong Excel hoặc chọn bỏ qua ô đó. Khi bỏ qua hoặc để trống, HOFF giữ liên kết ảnh cũ. Ô vừa có dữ liệu vừa có ảnh cần sửa trước khi nhập.
4. Nên chọn Import và cảnh báo để kiểm tra thay đổi trước khi ghi đè. Xem báo cáo theo từng dòng, gồm vị trí ảnh được gắn hoặc bỏ qua.

Hỗ trợ ảnh JPG, PNG và WebP nhúng theo ô do ExcelJS đọc được. Giới hạn ảnh theo FILE_MAX_IMAGE_MB, mặc định 10 MiB mỗi ảnh. Có thể ghép thêm ảnh giấy tờ người thân theo nhóm gia đình và hai trường tệp tiếp nhận. Ảnh CCCD và hộ chiếu cần xác định được giấy tờ trên hồ sơ hoặc ghép số giấy tờ. Không tải ảnh từ liên kết bên ngoài để suy đoán chủ sở hữu.

## Phạm vi kỹ thuật

- CORE-18 dùng URL ký sẵn cho từng phần 8 MiB. Trình duyệt PUT trực tiếp đến kho. Không nâng giới hạn Server Actions, Nginx hay các loại tệp khác. Nhập máy chấm công và báo cáo phép giữ bước chuẩn hóa riêng trước khi gửi.
- API kiểm tra chủ sở hữu, số phần, kích thước, ETag và loại tệp. Phiên đang chờ dùng dấu nhận diện multipart trong checksum, được thay bằng ETag khi hoàn tất. Tác vụ dọn tệp chờ sẽ hủy phiên bỏ dở. Không đổi schema.
- Worker kiểm tra ánh xạ, loại ảnh, phạm vi, hàng và ô. Kế hoạch nhập đã mã hóa chỉ chứa thông tin đối chiếu ảnh. Khi ghi, đọc lại file của tài khoản, so sánh vị trí và dấu kiểm tra nội dung, ghi liên kết vào đúng nhân sự trong giao dịch. Khi giao dịch lỗi, thu hồi các ảnh tạm chưa có bản ghi. Giữ nguyên kiểm tra phiên bản và quyền của HR-41.
- Chuyển đồng thời API, web và worker. Production đang giới hạn 30 MB mỗi yêu cầu vào kho, cao hơn kích thước mỗi phần.

## Đã kiểm tra

- Cùng hồ sơ Chrome HELIOSOFFICIAL, trên Trial chọn Ảnh CC/CCCD/CMND mặt trước và kiểm tra danh sách ảnh hộ chiếu, đại diện, mặt sau. Không gửi tệp lên Trial. Dung lượng 100 MB là yêu cầu riêng của HOFF.
- Trên HOFF cục bộ, dùng tệp Excel giả đúng 100 MiB, 5 ảnh, hai ảnh chồng tại I3. Chrome báo đúng 3 ảnh riêng, xác nhận bỏ qua I3, tạo thành công 2/2 hồ sơ và báo ảnh tại G2, I2, J2. PostgreSQL, MinIO và bộ xử lý tệp thật. Phiên QA, HTTP và hàng đợi chạy trong môi trường thử riêng.
- Kiểm thử tích hợp xác minh 13 phần khớp từng byte, vượt 1 byte, thiếu phần, sai chủ sở hữu, rollback, cập nhật trống, ảnh đại diện, CCCD, hộ chiếu và tiếp nhận. Chạy `apps/api/test/hr42-images.integration.cjs` bằng ts-node/register/transpile-only với DB thử của HR-41, MinIO tại 127.0.0.1:9000 và bucket riêng dạng helios-hr41-qa-<số>. Chỉ dùng dữ liệu giả.
- Đọc bản xuất của người dùng tại máy, không tải lên. 9 dòng, 76 ảnh, 10 ảnh có vị trí riêng, 33 ảnh ở CN6 và 33 ảnh ở CO6. Không đủ căn cứ gán 66 ảnh chồng vào người cụ thể. Không thay đổi file hay dữ liệu nhân sự thật.
