# CT-16, CT-17, CT-18 · Đối chiếu chín màn hình cài đặt hợp đồng

Ngày 20/12/2026, Chrome HELIOSOFFICIAL. Đã mở Trial và production ecfac4c cùng hồ sơ, sau đăng nhập quản trị. Dữ liệu ghi hợp lệ, chỉnh sửa và kiểm thử quyền dùng môi trường riêng chạy PostgreSQL 18, Keycloak và Redis. Không sao chép nhân sự, lương hay cài đặt công ty từ Trial vào production.

| Màn hình | Kết quả so sánh và phạm vi |
|---|---|
| 1. Cài đặt chung | Cùng 15 từ khóa, bộ đếm, 4 công tắc, cửa sổ lịch sử, khoảng ngày và 4 tác vụ. Căn công tắc theo đầu dòng, bỏ độ lệch bộ đếm, sửa ngắt dòng và giải thích định dạng ngày. Giữ các giá trị chính sách riêng của từng hệ thống. |
| 2. Loại phụ cấp | Kiểm tra 5 cột, thuế, đơn vị, tiền, trạng thái, menu chuột phải, thêm, bỏ dòng, hủy và xuất. Sửa bỏ dòng cuối không ghi đè dòng gốc khi thêm lại. |
| 3. Hình thức lương | Cột mã, tên, số tiền được căn lại từ 245/395/126 thành 227/361/131 px trên khung 1.000 px. Điểm đầu cột trạng thái ở x=1344. Trial có thanh cuộn chiếm 6 px khi nhiều dòng. Bản mặc định chỉ sửa số tiền, không xóa. Bản tự tạo nhập được mã và tên. |
| 4. Import loại phụ cấp | A tên, B tiền. Mở lại ghi nhớ ánh xạ sau lần nhập có dòng thành công. Không lưu tệp hoặc dữ liệu tiền trong tùy chọn. |
| 5. Lịch sử import loại phụ cấp | 6 cột. Tiêu đề cao 35 px, dòng 54 px. Tỷ lệ kết quả tách biệt tiến độ xử lý. |
| 6. Chi tiết import loại phụ cấp | Cùng ánh xạ với Trial 4007. Các cột 69/108/482/325 px. Đã đối chiếu dòng 170018 trong QA. |
| 7. Import hình thức lương | A mã, B tên. Lưu ánh xạ riêng theo tài khoản và danh mục bằng UserPreference. Hộp Import ở cuối thanh công cụ không bị cắt trong khung 390 px. |
| 8. Lịch sử import hình thức lương | Đã mở qua menu và liên kết từ chi tiết. Khớp thứ tự 6 cột, chênh lệch vị trí đường phân cột tối đa 1 px giữa hai bộ dữ liệu. |
| 9. Chi tiết import hình thức lương | So với Trial 4008, 59/89/413/423 px. Cả hai chi tiết có đầu bảng y=188, cao 35 px, dòng 44 px. Có liên kết quay về lịch sử khi thiếu mã lần nhập. |

## Dữ liệu và giới hạn

- Production lúc đầu chưa có lịch sử. Theo xác nhận của chủ dự án, sau khi thử trên QA đã nhập hai tệp có một dòng lỗi vào lúc 17 giờ 07. [Thiếu tiền phụ cấp](https://office.sunrockgroup.vn/admin/settings/allowance-types/importdetail?ID=b16cd5d0-e8c5-4e65-a55a-b011379cca62) và [thiếu tên hình thức lương](https://office.sunrockgroup.vn/admin/settings/salary-methods/importdetail?ID=fe123176-f92f-4fa7-93a2-2ae075671f99) đều 0/1, kết thúc 100%. Sau tải lại vẫn 8 phụ cấp và 3 hình thức lương. Hai nhật ký cũ giữ thông báo tại lúc nhập. Không sửa, xóa hoặc ghi chính sách lên production.
- Đã tải 4 tệp từ trình duyệt, kiểm tra trang Sheet1, thứ tự và số cột khớp 7/5. Trial có 74/21 bản ghi, production 8/3. Đã thử xuất thêm khi chọn một dòng trên Trial, vẫn xuất toàn bộ. ID Helios dạng chuỗi, Trial dạng số. Độ rộng cột Excel phụ thuộc dữ liệu.
- QA dùng dữ liệu cùng lần nhập 4007, 4008. Đã mở lại lịch sử và chi tiết với kết quả tạo mới, trùng bị bỏ qua và sai dữ liệu. Trial cho nhập trùng, Helios giữ kiểm tra mã và tên chuẩn hóa để tránh cộng gộp khi tính lương. Các bản ghi Trial cũ giữ trạng thái tắt. Không phát sinh thay đổi Trial trong vòng này.
- Đã lưu 180019 cho dòng mặc định QA rồi mở lại. Chọn cả 5 dòng chỉ đưa 2 dòng tự tạo vào xác nhận xóa, đã hủy. Đã lưu riêng hai dòng thay thế sau khi bỏ dòng đang sửa và thấy cả bản gốc lẫn bản mới. Kiểm tra hiển thị menu trên khung 390 px và danh sách, cài đặt, lịch sử, nhập, chi tiết trên Chrome rộng 1920 px.
- Mẫu khóa hằng bị từ chối, mẫu có bộ đếm lưu và đọc lại, lọc lịch sử thành công. Kiểm thử API bao gồm phân quyền, duyệt, từ chối, gia hạn, phiên bản cũ, chặn trùng giữa hai API, mã hóa, xuất và nhập lại. Kiểm thử hủy bản nháp trước duyệt gồm trạng thái chờ, đã trả lại và đã rút. Không thay đổi quyền của người dùng thật.

## Kiểm thử trước triển khai

Typecheck, build web và API, 2.319 kiểm thử đơn vị, 153 kiểm thử tích hợp, 202 kiểm tra chính sách giao diện và 44 kiểm thử web liên quan đều đạt. ESLint 0 lỗi, 89 cảnh báo. Kiểm kê tính năng thường và strict đạt. Không thêm migration, tuyến API hoặc phụ thuộc.

## Chi tiết lịch sử cài đặt chung

Đã mở lịch sử trên Trial, chọn Chi tiết và thử hai thẻ Thay đổi và Toàn bộ cài đặt. Tái hiện trên QA với bộ đếm 2360 và mẫu `{person_code}-{contract_count}-{count,5}`. Khi tắt quy trình duyệt, thẻ đầu có một dòng từ Có sang Không. Thẻ sau khớp cả 6 dòng, gồm cả giá trị 0. Kiểm tra chiều rộng hai hộp 800 và 1.002 px, ngắt dòng, đổi thẻ bằng bàn phím, nhấn Escape trở lại danh sách và bộ lọc. API chỉ trả trường cài đặt hợp đồng từ bản ghi lịch sử. Không suy diễn giá trị cũ từ cấu hình hiện tại. Production chưa có bản ghi thay đổi chính sách.

Sau bổ sung, 2.322 kiểm thử đơn vị, 153 kiểm thử tích hợp, 202 kiểm tra chính sách giao diện và 45 kiểm thử web liên quan đều đạt. Build và kiểm tra kiểu dữ liệu đều đạt.

## Hậu kiểm production và rà màu

17 giờ 45, xác nhận `4146c60` trên web, API và worker. Bản sao lưu đọc trọn vẹn, 232 phần dữ liệu. Cả hai migration hợp đồng trùng checksum với mã nguồn. Database, Redis và worker đều hoạt động. Đã tải lại cả 9 trang với quyền quản trị trên Chrome. Khi thiếu phiên, 10 API trả 401 và 9 trang chuyển hướng.

Đã mở cả 3 hộp sửa hình thức lương mặc định 798×226 px, xác nhận mã và tên bị khóa, trường tiền mở, không có Xóa kể cả khi chọn tất cả. Đo các cột 50/227/361/131/231 px. Đã kiểm tra hộp sửa phụ cấp 728×250 px và đơn vị ngày, tháng, năm. Hai trang nhập hiển thị đúng 5 và 4 trường, đã thêm rồi bỏ dòng trống. Từ trang thiếu ID có thể đi đến lịch sử và bấm 0/1 để tới đúng dòng lỗi. Hai chi tiết đều hiện Lỗi 1 và giải thích khi mở. Không gửi thêm tệp. Bốn công tắc giữ nguyên và lịch sử chung vẫn trống.

Khi đối chiếu ảnh, phát hiện nhãn hoạt động, viền ô chọn và đường kẻ nhạt hơn Trial. Trial chỉ tô nền dòng đang rê chuột, dùng ô đánh dấu để nhận biết dòng được chọn. Đã chỉnh trong phạm vi CT-16 đến CT-18, giữ dấu hiệu tiêu điểm cho người dùng bàn phím.
