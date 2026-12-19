# HR-04 · Đối chiếu hồ sơ nhân sự ngày 19/12/2026

## Phạm vi

Dùng Chrome HELIOSOFFICIAL cho 1Office Trial và Helios QA tại cổng 3150. Phiên production đã đăng nhập nằm trong trình duyệt tích hợp. Mở hồ sơ QA-CC-23 từ danh sách trên bản 17abc7d, kiểm tra lần lượt Sơ yếu lý lịch, Công việc, Chứng chỉ, Công tác đảng, Phúc lợi, Sức khỏe, Tiếp nhận, Thôi việc, Đính kèm, Đối tượng liên quan. Cả mười thẻ chuyển được, không tràn ngang biểu mẫu và trang, hai nút Cập nhật và Hủy bỏ trong vùng nhìn. Hủy quay lại danh sách. Kiểm tra tương tự trên bản mới ở QA. Không lưu thay đổi trên production.

## Đối chiếu và kết quả

| Thao tác | Trial | Helios QA |
|---|---|---|
| Chọn ảnh không có QR ở ô mặt trước | Hộp hai mặt, Cập nhật, bảng ba cột tên trường, giá trị hiện tại và giá trị bóc tách. 1AI nhận sai độ dài số thử, đã sửa trước khi lưu | Trình duyệt đọc QR trước rồi dùng OCR tiếng Việt khi cần. Trên ảnh chữ giả lập OCR đọc sai dấu trong tên. Đã bỏ dòng, thêm lại và điền đúng tên trước khi lưu. Chỉ đưa vào bản nháp sau khi xác nhận |
| Địa chỉ cũ trên ảnh | Hồ sơ QA 13167 tách được 12 đường QA, Phường Trúc Bạch, Quận Ba Đình, Hà Nội | Mở lại đúng 12 đường QA và Phường Ba Đình, Thành phố Hà Nội, Việt Nam. Giữ ảnh sau, mở lại được ảnh trước, đúng họ tên và số giấy tờ giả lập |
| Ngạch theo vị trí | Tạo riêng QA_HR04_1912_G và QA_HR04_1912_R. Bậc 3 khi ô tiền trống cho 2.184.000 và 2.400.000 đồng, khóa ô tiền. Dải trên danh sách dùng mức thấp nhất của từng bậc | Thử cả hai mức và hệ số 1,75 nhân 2.000.000 được 3.500.000 đồng. Đổi vị trí bỏ mức nháp, giữ khoản khác. Lưu bậc 2 rồi mở lại từ danh sách đúng 2.002.000 đồng |
| Phân quyền | Phiên quản lý trên Trial | Tài khoản QA chỉ được sửa hồ sơ của chính nó. Khi có quyền lương nhưng thiếu quyền quản lý thông tin nhạy cảm, không có ô tải ảnh căn cước. Đóng phiên và thay quyền lương bằng quyền quản lý thông tin nhạy cảm trên chính hồ sơ QA, thử lưu ảnh. API kiểm tra phạm vi nhân viên và quyền lương, giới hạn khi yêu cầu ngạch ở vị trí khác |

## Giới hạn và dữ liệu thử

- Công cụ nhận dạng khác 1AI. Người dùng cần kiểm tra kết quả trước khi lưu. Ảnh được nhận dạng trên trình duyệt. Tệp được lưu vào hệ thống Helios khi cập nhật hồ sơ. Dữ liệu đối chiếu có 10.035 đơn vị cũ, 464 trường hợp nhiều điểm đến, 1.494 tên cũ bổ sung. Nếu không xác định được duy nhất thì chọn hoặc điều chỉnh thủ công. Nguồn [Địa Chỉ Việt](https://github.com/HuyChuong/vietnam-administrative-units/blob/17bc7dd44aa71b1aff671664c6ccb2bd21ed5e32/data/xa-cu-moi.json) và [Dorabot](https://github.com/Dorabot-io/sap-nhap-2025/blob/9a89430af417136569bd89010806bb3ebf024041/data/tat-ca.json) theo [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Đã ghép tên, mã và rút gọn thành chỉ mục. Tệp JSON kèm nguồn và giấy phép.
- Trial giữ 0 trên dòng đã có số 0 khi đổi bậc. Helios giữ mức lịch sử nếu không chọn lại và điền mức cấu hình khi chủ động chọn bậc. Ngạch khóa theo dải dùng mức thấp nhất. Mức cho phép sửa phải trong giới hạn. Kiểm tra làm tròn 2.000.100 nhân 1,005 thành 2.010.101 đồng. Hệ số được kiểm tra trên Helios bằng dữ liệu giả lập. Chưa đo riêng một lần lưu hệ số trên Trial.
- Cấu hình ngạch phục vụ HR-04 gồm thêm, sửa, nhân bản, tìm kiếm, chọn vị trí và đổi trạng thái. Quyền vào trang cài đặt theo khung quản trị hiện hữu. Chưa triển khai nhập, xuất hay xóa hẳn danh mục ngạch của Trial trong phạm vi chỉnh hồ sơ. Hồ sơ và các nhóm con vẫn lưu tuần tự.
- Giữ hồ sơ giả lập QA_HR04_1912_X trên Trial với số tiền 0. Đã tắt cả hai ngạch thử. Local đã trả vị trí và lương về ban đầu, ngừng cả ba ngạch, thu hồi quyền, kết thúc phiên và khóa tài khoản. Dữ liệu kiểm thử không đi kèm migration.
