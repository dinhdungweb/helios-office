# HR-04 · Ngạch bậc lương · 20/12/2026

## Đối chiếu Chrome HELIOSOFFICIAL

Mở 1Office Trial, Cài đặt nhân sự → Ngạch bậc lương và Helios ở cùng hồ sơ. Chỉ nhập dữ liệu giả. Không ký, lưu, gửi duyệt hay chỉnh sửa hợp đồng thật. Trên Helios dùng PostgreSQL, Redis, Keycloak riêng và tài khoản QA một lần.

| Thao tác | Kết quả kiểm tra |
| --- | --- |
| Danh sách | 7 cột gồm chọn dòng. Dải hiển thị theo Min, mô tả nằm dưới tên. Chọn dòng thay tiêu đề bằng Xóa. Menu Trạng thái, Sửa, Xóa, Nhân bản. |
| Tạo, sửa, sao chép | Thử ba trường bắt buộc, vị trí, trạng thái, khóa số tiền, ba loại bậc và hai cách tạo. Trial tạo QA_HR04_2012_DUP bằng Nhân bản, xác nhận trạng thái mới hoạt động và có thể tắt. |
| Tăng đều | Bắt đầu 2.012.000, ba bậc, 10%. Mức sinh 2.012.000, 2.213.000, 2.414.000. Sửa riêng bậc 2 thành 2.333.333. Chênh lệch +321.333đ (+16%) và +80.667đ (+3.5%). Lưu và mở lại trên Helios đúng 3 mức. |
| Dải lương | Trial bậc 1 từ 2.000.000 đến 2.650.000, bậc 2 từ 2.200.000 đến 2.850.000. Tăng Min dòng 1 lên 2.050.000 không thay ô tạo dãy. Chênh lệch tính theo trung điểm giảm từ 200.000 xuống 175.000. Hoàn nguyên dữ liệu thử. |
| Theo hệ số | Bản nháp Trial hiển thị HS 1,85 và tự điền, khóa 3.700.000 khi ngạch không cho sửa. Đã xác minh cả trường hợp không có ngạch khả dụng. |
| Hợp đồng Helios | Chọn bậc sau khi cuộn, lưu hợp đồng giả cho QA_CT_GRADE, mở lại, tắt ngạch và tải lại. Vẫn hiển thị đúng mã, bậc 2 và số tiền 3.700.000. Dải cho sửa gợi ý 2.200.000, nhập 2.650.000 được. Đổi sang hồ sơ lương thường không mang theo số tiền. QA_CT_EMPTY không chọn được bậc. |
| Bảo vệ dữ liệu | Khi xóa chung một ngạch trống và một ngạch đã dùng, cả hai vẫn còn sau tải lại. Xóa riêng bản sao đã xuất được trong QA. API kiểm tra phiên bản và khóa toàn bộ lựa chọn. |
| Xuất | Nút Export xuất toàn bộ danh mục kể cả khi đang tích chọn dòng, đúng như 1Office Trial. File ngach_bac_luong_ddMMyyyy.xlsx có Sheet1, Arial 11, 14 cột, bộ lọc tới dòng cuối. API còn hỗ trợ chỉ định ID khi cần xuất riêng. |

## Các lần nhập trên Trial

| ID | Kết quả | Nguyên nhân hoặc dữ liệu |
| --- | --- | --- |
| 4003 | 0/6 | Dùng mã vị trí thay vì tên ở cột D |
| 4004 | 6/6 | Tên vị trí chính xác. X cố định, Y dải, Z hệ số, mỗi ngạch 2 bậc |
| 4005 | 0/3 | Trùng mã, sai vị trí, trùng mã |
| 4006 | 0/1 | Thiếu bậc lương |

So sánh nội dung 96 ô của 6 dòng kết quả 4004 ở Chrome với cùng tệp nhập trên Helios, không có chênh lệch. Kiểm tra lại 0/3 trên Chrome, mở lỗi trùng mã. Đối chiếu 0/6 và 0/1 bằng bộ đọc Excel trên cùng tệp. Lịch sử Helios chỉ lưu nội dung dòng ở dạng mã hóa. Nhật ký hoạt động không ghi mức lương.

## Phạm vi và giới hạn

- Bốn ngạch thử QA_HR04_2012_DUP, X, Y, Z đều tắt trên Trial sau khi đo. Không lưu hợp đồng trên Trial. Trường hợp mẫu hợp đồng tự chuyển sang lương thường chưa xác minh được sửa tiền dải trên Trial. Kiểm tra giới hạn dải bằng QA và kiểm thử máy chủ.
- Đã tải file thật từ Trial và hai file Helios qua Chrome ở trang chi tiết nhập và danh sách có chọn một dòng. Với từng file, hàng tiêu đề và 6 dòng X/Y/Z khớp 98/98 giá trị và định dạng được kiểm tra bằng ExcelJS (kiểu ô, phông, cỡ chữ, đậm, căn ngang/dọc, xuống dòng, viền, định dạng số). Độ rộng theo nội dung, bộ lọc A1:N25 ở Trial và A1:N7 ở Helios do số lượng bản ghi khác nhau. Không sao chép nội dung các ngạch ngoài QA sang Helios.
- Helios bảo vệ ngạch đã dùng, yêu cầu vị trí hợp đồng trùng vị trí trong hồ sơ khi lưu bậc. Phân quyền công ty, giới hạn phòng ban và xung đột thao tác được kiểm tra ở tầng API.
- Không nhập dữ liệu thử vào production. Giao diện sau đăng nhập cần được kiểm tra trên phiên quản trị production còn hiệu lực.
