# HR-04 · Hậu kiểm Ngạch bậc lương ngày 20/12/2026

## Bằng chứng trước phát hành

Kiểm tra 1Office Trial, Helios production 58fe7e6 và Helios thử nghiệm trên cùng hồ sơ Chrome HELIOSOFFICIAL. Dùng tài khoản quản trị hệ thống và bộ dữ liệu giả trong PostgreSQL, Redis, Keycloak tách biệt. Không lưu hợp đồng hoặc tạo vị trí trên hệ thống thật. Đã hủy bản nháp trên Trial.

| Màn hình | Quan sát và cách kiểm tra |
| --- | --- |
| Danh sách | Production chưa có ngạch. Kiểm tra 7 cột, tạo mới, import, export. Trial mở Hợp đồng lao động từ Cài đặt đối tượng bằng rê chuột. Bản sửa thu gọn Cài đặt chung, hỗ trợ bàn phím và trả về phân hệ hợp đồng. |
| Thêm, sửa, nhân bản | Đổi cách tạo trên Trial giữ 2.014.000 đã chỉnh. Helios cũ trở về mức đầu vào. Bản sửa lưu và mở lại đủ 2.014.000, 2.100.000, 2.200.000. Tạo từ 2.012.000 với 10% ra 2.012.000, 2.213.000, 2.414.000. Sửa riêng bậc 2 thành 2.333.333, nhân bản có đuôi -1, chênh 321.333 và 16%. Tắt bản sao, hủy xóa, tải lại vẫn có bản sao không hoạt động. Kiểm tra API xóa trên dữ liệu cô lập. |
| Dải, hệ số | Theo dõi đến khi Trial tính xong. Đổi Max tạo dãy cập nhật bậc đầu từ cả hai cận của bộ sinh, kể cả khi đã chỉnh Min ở dòng đầu. Đổi hệ số sang cố định giữ 3.000.000 và 3.700.000, đơn giá 2.000.000. |
| Vị trí áp dụng | Trial mở Tạo nhanh từ dấu cộng trong ô tìm kiếm. Kiểm tra vị trí cha, chức vụ, nhóm, khoảng lương và mô tả. Escape chỉ đóng cửa sổ con. Thử bỏ trống tên, đảo khoảng và tạo mã tự sinh POS-0001 trong QA. Vị trí con được chọn, thêm vị trí cha, lưu rồi tải lại đủ hai vị trí. Nhóm quyền chỉ là liên kết cấu hình. Mã hóa hai cận, không ghi số tiền vào audit. |
| Import | 14 trường mặc định, danh sách cột A–CB, gõ tìm trong ô, thêm dòng trống thứ 15, xóa dòng, thông báo thiếu trường, cột, tệp và hủy bỏ. Chặn trùng trường và cột khi tạo ánh xạ. |
| Lịch sử | Production chưa có lịch sử. Tại QA mở từ menu Import và nhấp lại kết quả 6/6. Đối chiếu 6 cột, hàng tiêu đề 35 px, dữ liệu 54 px với Trial. |
| Chi tiết | Production chặn đường dẫn thiếu ID. Trên QA kiểm tra 16 cột, kích thước nhãn, thông báo ở dòng cuối, thu gọn bằng Escape, bộ đếm và tóm tắt. |
| Hợp đồng | Production mở form mới ở trạng thái chưa chọn nhân sự. Trial cho nhập 2.000.000 khi vị trí không có ngạch. QA có lương gross, cho nhập tay khi không có bậc, đổi nhân sự xóa số tiền cũ. Chọn bậc 3 tự điền 2.414.000 và khóa. Kiểm thử quyền theo nhân sự độc lập với quyền quản lý hợp đồng và chặn hai nhóm lương cùng ngày. |

## Dữ liệu và công cụ đối chiếu

Tệp có tên vị trí khớp Trial 4004 ở 96/96 ô hiển thị. Tệp thiếu mức khớp Trial 4006 ở 16/16 ô. Tệp chứa DUP, ERR, X cho 1/3 khi mã DUP còn trống. Nhập lại khi mã đã có khớp Trial 4005 ở 48/48 ô và cùng thông báo vị trí không tồn tại. Mẫu 4003 dùng mã thay tên bị từ chối 0/6. Đổi riêng mã ngạch để tách lỗi vị trí khỏi lỗi trùng, xác nhận lỗi trên hàng cuối.

Tải qua Chrome bản Excel mới nhất từ trang chi tiết của QA. So với file tải từ Trial bằng ExcelJS, cùng Sheet1 và 14 cột. Với tiêu đề và 6 dòng X/Y/Z, khớp 98/98 giá trị và 98/98 định dạng kiểm tra. File QA gồm thêm hai ngạch, bộ lọc A1:N13. Không đưa file có dữ liệu lương vào git.

Chạy 2.279 kiểm thử đơn vị API, 140 kiểm thử API đầu cuối, 202 kiểm thử web. TypeScript và build đạt. Lint 0 lỗi, 89 cảnh báo. Audit tính năng nghiêm ngặt 0 lỗi, 0 cảnh báo. Đã đọc kiểm chứng bản sao QA trước khi chạy migration 20261220102000_hr04_job_position_settings. Migration chỉ thêm bảng liên kết và chỉ mục. Đã dừng cả hai môi trường tạm.

## Giới hạn

- Helios đọc 2000000.00 là 2 triệu và từ chối phần lẻ khác 0. Trial có thể biến số này thành 200 triệu khi sinh bậc. Không lặp lại lỗi đó.
- Khi bỏ chọn cách tạo, Helios giữ các bậc đã chỉnh. Trial có thể đặt các bậc về cùng mức. Khi thời gian nhập tính theo phút, Helios dùng nhãn Thời gian thay cho chữ Kết thúc bị lặp ở Trial.
- Menu Hợp đồng lao động dẫn tới hai trang tương ứng đã có. Ba trang khác của Trial là Cài đặt chung hợp đồng, Loại phụ cấp và Hình thức lương chưa có trang độc lập tương ứng. Danh mục thành phần lương và mẫu hợp đồng của Helios vẫn truy cập được. Không đổi giao diện toàn bộ phân hệ hợp đồng.
- Chỉ đối chiếu trình duyệt với vai trò quản trị. Các vai trò bị giới hạn kiểm tra qua API.

## Hậu kiểm production df38611

Ngày 20/12/2026 lúc 10 giờ 50, máy chủ xác nhận DEPLOY_OK. Web, API, worker cùng phiên bản. Cơ sở dữ liệu, Redis và worker hoạt động. Đọc hết bản sao 774.684 byte trước migration bằng pg_restore, gồm 227 phần dữ liệu. Hai mã kiểm tra migration khớp với git. Bảng JobPositionSettings có 8 cột, 4 khóa ngoại và 4 chỉ mục hợp lệ.

Đã tải lại trang trên Chrome HELIOSOFFICIAL. Menu Hợp đồng lao động mở bằng phím phải. Kiểm tra bảy cột, số tiền dán, đổi cách tạo giữ bậc đầu 2.014.000, dải từ 2.000.000–2.500.000 đến 2.200.000–2.700.000. Hệ số 1,5 tăng 0,35 cho 3.000.000, 3.700.000, 4.400.000. Đổi sang cố định giữ cả ba mức. Tạo nhanh vị trí tải được danh mục, Escape đóng riêng hộp thoại con, mô tả tách khỏi cận lương.

Kiểm tra Import đủ 14 dòng, thêm dòng 15, hai lỗi thiếu dữ liệu, tìm được CB trong 80 cột, xóa dòng, báo thiếu tệp. Lịch sử hiện sáu cột. Chi tiết không có ID báo lần nhập không hợp lệ. Mở form hợp đồng mới, chưa chọn nhân sự. Cơ sở dữ liệu sản xuất chưa có ngạch và lịch sử. Excel tải trực tiếp từ production có Sheet1 với A1:N1, 14/14 ô tiêu đề khớp giá trị và định dạng với QA. Chưa nhập tệp hay tạo bản ghi vào production.

## Căn lại giao diện sau khi đo trên production

Đo ở 1.920 × 791 CSS px, so trực tiếp với Trial. Bản df38611 còn lệch 1 px ở đầu bảng, 2 px ở hai cột cuối. Ô phần trăm hiển thị lặp ký hiệu và cuộn trang Import làm dịch cả cửa sổ. Bản tiếp theo dùng vùng cuộn cho phần ánh xạ trên máy tính. Nút Cập nhật và Hủy bỏ luôn trong vùng nhìn. Trial có thể đẩy thanh này khỏi màn hình trước lần cuộn đầu.

QA tách biệt dùng dữ liệu giả. Danh sách bắt đầu ở (575, 127), rộng 1.000 px, bảy cột lần lượt rộng 50, 173, 197, 164, 75, 197, 144 px khi làm tròn, hàng tiêu đề cao 45 px. Lịch sử có sáu cột đúng tọa độ Trial, hàng tiêu đề cao 35 px. Kiểm tra tăng 10% trên 2.012.000, chỉ còn một ký hiệu phần trăm. Dòng 15 được lấy nét phía trên thanh lưu, menu mở lên trên, tìm CB rồi dùng phím mũi tên và Enter, xóa dòng và kiểm tra thông báo thiếu tệp. Cửa sổ không cuộn theo danh sách. Đã dừng môi trường tạm. Kiểm tra lại UI 202/202, TypeScript, build, lint và audit.
