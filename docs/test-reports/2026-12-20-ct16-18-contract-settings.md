# CT-16, CT-17, CT-18 · Cài đặt hợp đồng lao động

Ngày 20/12/2026. Đối chiếu trong Chrome HELIOSOFFICIAL, cửa sổ 1920 × 791, tài khoản quản trị. Môi trường chạy thử dùng riêng PostgreSQL 18, Keycloak và Redis. Tài khoản trong các kiểm thử tích hợp HTTP là dữ liệu giả lập, dùng bộ kiểm tra quyền thật.

## Những gì đã mở

| Màn hình 1Office Trial | Trang Helios | Đã kiểm tra |
|---|---|---|
| Cài đặt nhân sự → Hợp đồng lao động → Cài đặt chung | `/admin/settings/contract-general` | Mở và thu gọn, gợi ý 15 từ khóa, bộ đếm, 4 công tắc, lịch sử và lọc. Lưu và tải lại trên Helios QA. |
| Loại phụ cấp | `/admin/settings/allowance-types` | Thêm, sửa, menu chuột phải, nhân bản, cột chịu thuế, số tiền và đơn vị, trạng thái |
| Hình thức lương | `/admin/settings/salary-methods` | Mã và tên, tiền có thể để trống, thêm, sửa, menu, nhân bản, trạng thái |
| Import, lịch sử và chi tiết của từng danh mục | Mỗi danh mục có `/import`, `/importhistories`, `/importdetail?ID=…` | Tải hai tệp riêng, chọn trường và cột, kiểm tra thông báo, mở lại từ lịch sử rồi xuất danh mục |
| Tạo hợp đồng và quy trình duyệt | Trang tạo hợp đồng, trình cấu hình duyệt và đơn duyệt | Đối chiếu mã bị khóa, chọn khoản trong hợp đồng Trial. Hai quy trình duyệt được chạy bằng API Helios tách biệt. |

## Bằng chứng từ bản mẫu

- Menu đối tượng mở năm mục theo thứ tự Cài đặt chung, Loại hợp đồng lao động, Loại phụ cấp, Hình thức lương, Ngạch bậc lương. Mẫu hợp đồng của Helios vẫn truy cập được.
- Cấu trúc `{person_code}-{contract_count}-{count,5}`, bộ đếm 267, trường bị khóa ở màn tạo hiển thị `-01-00268` khi chưa chọn nhân viên. Không ghi đè cấu hình toàn công ty trên Trial hay production.
- Dữ liệu QA riêng trên Trial gồm phụ cấp 249, 170.018 đồng/tháng, có chịu thuế và hình thức lương 30, mã QACT181139, 180.019 đồng. Chọn trong hợp đồng chưa lưu tự điền đúng hai khoản, tên trong bộ chọn không kèm đơn vị. Không tự đổi đơn giá ngày hay năm thành tiền tháng.
- Excel thử chỉ có hai cột bắt buộc. Trial lần nhập 4007 và 4008 tạo thêm phụ cấp 250 và hình thức 31. Helios QA nhập vào cơ sở dữ liệu trống, 1/1 mỗi tệp. Hai hệ thống đều hiển thị đúng hai trường đã chọn sau STT và Kết quả. Trường phụ cấp không chỉ định đơn vị khi nhập nhận Tháng. Nhân bản của Trial mở biểu mẫu tạo trống, đã thử lại cả hai danh mục.
- Đã mở Excel xuất từ cả hai bằng ExcelJS. Hai bộ tiêu đề khớp 7/7 và 5/5, các giá trị dòng thử bằng nhau trừ ID do từng hệ thống cấp. Helios dùng UUID. Cột ghép số tiền và đơn vị không được nhập ngược như một khoản tiền thứ hai.
- Đo trên Chrome sau sửa, hàng tiêu đề chi tiết y=188 cao 35 px, dòng kết quả y=223 cao 44 px. Các chiều rộng tương ứng lần lượt là 69, 108, 482, 325 px và 59, 89, 413, 423 px. Dữ liệu lịch sử phụ thuộc tài khoản, ảnh đại diện và thời gian chạy.

## Quy tắc áp dụng và giới hạn

- Cấu hình trống giữ mã HĐ theo năm và quyền nhập mã hiện có, không tự bật quyền hay duyệt. Khi có mẫu, việc xem trước không tăng bộ đếm. Ghi mã trong giao dịch, bỏ qua số đã dùng. Kiểm tra quyền toàn công ty, phiên bản trước ghi, nhật ký trong cùng giao dịch, chặn cập nhật cũ. Nhánh được xác định theo đơn vị chi nhánh gần nhất, nếu không có dùng đơn vị gốc.
- Khi yêu cầu duyệt, tạo, gia hạn và sửa chờ quyết định trước khi ghi vào hợp đồng. Người gửi cần liên kết nhân sự. Nhập hàng loạt và tạo hợp đồng kèm hồ sơ sẽ báo cần trình duyệt từ trang hợp đồng. Tệp scan đính kèm sau duyệt. Thanh lý và quản lý phụ lục dùng nghiệp vụ riêng hiện có. Cấu hình loại dữ liệu hết hiệu lực áp dụng cho cả phụ lục. Trial đang tắt duyệt, không đổi cấu hình chung để thử duyệt trực tiếp trên đó.
- PostgreSQL thử đã kiểm tra duyệt mặc định, quy trình chỉ định, từ chối, người ngoài phạm vi, tự duyệt, thu hồi quyền người gửi, phiên bản cũ, cập nhật và gia hạn. Không sinh lương, hợp đồng hoặc tiêu hao số khi từ chối. Đã kiểm tra ẩn tiền trong đơn với người duyệt không có quyền lương, bản nháp và dữ liệu nhập được mã hóa. Quyền bổ sung trên hợp đồng không cấp quyền xem toàn bộ lịch sử lương.
- Lương có hiệu lực hết ngày kết thúc hoặc thanh lý. Đã kiểm tra kỳ qua tháng cùng mốc 31/03 và 01/04, phụ lục, trường hợp có và thiếu khoản thay thế. Lịch sử gốc và tra cứu mức lương ngoài tính bảng lương không bị xóa.
- Danh mục dùng chung với thành phần lương. Giữ bảo vệ mã và tên chuẩn hóa trùng để không làm sai công thức. Đây là điểm khác với Trial cho phép nhập lặp. Từ chối ghi khi thiếu quyền toàn công ty, dữ liệu đã đổi hoặc thành phần đang bị tham chiếu. Kiểm tra đồng thời, nhập lại, sửa kèm thêm dòng, xóa theo phiên bản, dữ liệu mã hóa và hồi quy ngạch bậc lương trên môi trường thử.

## Kiểm tra trước phát hành

Hai migration chỉ tạo bảng và chỉ mục mới. Đã kiểm tra đọc bản sao lưu PostgreSQL local trước khi áp dụng. Web, API và worker QA đã khởi động lại, health đạt. Đã chạy build web, build API, typecheck, lint, audit strict, kiểm thử đơn vị, API, chính sách giao diện và kiểm thử web liên quan. Xem phần hậu kiểm riêng sau khi hệ thống phát hành hoàn tất.

## Hậu kiểm production ecfac4c ngày 20/12/2026

- 12 giờ 28, quy trình phát hành xác nhận `DEPLOY_OK ecfac4ca0d1d34e63c78ddd624b2e07bf26cba69`. Web, API và worker cùng phiên bản. PostgreSQL, Redis và worker đều báo hoạt động. Hai mã kiểm tra migration trùng tệp trong Git. Đã kiểm tra khóa ngoại và chỉ mục lịch sử.
- Bản sao lưu trước cập nhật 781.230 byte, quyền 600, đọc được 228 phần dữ liệu bằng pg_restore. Không thực hiện phục hồi vào dữ liệu đang chạy.
- Đạt 2.303 kiểm thử đơn vị, 151 kiểm thử API, 202 kiểm tra giao diện. Typecheck và build đạt. Lint 0 lỗi, 89 cảnh báo. Audit strict 0 lỗi, 0 cảnh báo, không thiếu tuyến API. Thêm 39 kiểm thử web liên quan đã qua tại local.
- Production không có dữ liệu thử nêu trên và chưa lưu chính sách mới. Đã xác nhận 10 yêu cầu API không có phiên trả 401, 9 trang quản trị chuyển về đăng nhập. Mở trang Cài đặt chung trên Chrome HELIOSOFFICIAL sau triển khai cũng chuyển về đăng nhập. Còn chờ xác minh giao diện khi đã có phiên quản trị.
- Đã tải lại và xác nhận 249, 250, 30 và 31 trên Trial đều Không hoạt động. Chưa xóa vì chưa nhận xác nhận. Môi trường tách biệt đã dừng và hủy dữ liệu tạm.
