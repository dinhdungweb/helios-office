# Chấm công cá nhân trên production ngày 31/12/2026

Phạm vi gồm AT-22, AT-24, LV-05, LV-06, LV-15 và LV-40. Đối chiếu [lượt thử bằng nhân viên 13155 trên Trial](2026-12-31-at24-employee.md) với nhóm Nhân viên trên HOFF. Trên Chrome HELIOSOFFICIAL đã mở lại lịch và hộp tạo đơn của Trial, cài đặt đơn nghỉ, đơn QA 1196 và bảng công HOFF. Dùng phiên trình duyệt riêng để xem lịch bằng nhân viên QA trên production. Gửi, sửa, duyệt và thử các lệnh bị chặn qua API production bằng phiên Keycloak của từng tài khoản thử.

## Quyền và quy trình

Ba tài khoản thử dùng nhóm Nhân viên hiện có. Một người được gán làm quản lý trực tiếp duy nhất của người gửi, người còn lại là đồng nghiệp không được phân công. Không có người nhận ngoài nhóm QA. Quản lý được giao một bước trên production. Trial dùng hai bước. Không thay đổi quy trình, tài khoản thật hoặc hạn mức tính công chung để làm cho số bước trùng nhau.

Trên cả tám loại, người gửi được sửa và đính kèm trước khi có quyết định. Cập nhật giữ mã và chỉ còn một bước hoạt động. Gửi lại phiên bản cũ bị từ chối. Đọc chi tiết và lịch sử của đồng nghiệp nhận HTTP 404. Sửa hộ, duyệt hộ khi chưa được giao và tự duyệt nhận 403. Tài khoản cá nhân không được tạo hộ hoặc xem bảng công quản trị. Sau khi quản lý duyệt, API chặn sửa, rút và hủy của chủ đơn. Quyền đính kèm không còn.

## Kết quả thực tế trước sửa

Các ngày dưới đây thuộc tháng 12/2026. Mỗi ca chính từ 08h đến 17h, nghỉ trưa một giờ. Ngày kiểm tra đổi ca riêng để không ghi đè tình huống vắng mặt. Một số ngày thử có thêm chốt để phân biệt thời lượng theo đơn với giờ thực tế.

| Loại | Số cuối mã HOFF | Kết quả trên production |
|---|---|---|
| Checkin/out | 11, 19 | Chỉ bổ sung giờ ra thì 0 giờ. Đã có giờ vào 08h thì đủ 480 phút. |
| Xin nghỉ | 17 | Nghỉ nửa ca sau, làm 240 phút buổi sáng, trừ đúng 0,5 ngày và không giữ phép sau duyệt. Ngày 31 không có ca bị từ chối trước khi sửa. |
| Vắng mặt | 12, 20 | 08h–09h tính 60 phút khi không có chốt. Có chốt 09h–17h thì đủ 480 phút và hết muộn 60 phút. |
| Làm thêm | 13, 21 | 17h–19h ghi 120 phút làm thêm. Ca chính 0 hoặc 480 phút tùy chốt. |
| Công tác | 14 | 08h–17h ghi 480 phút, 1 công, không có chốt thật. |
| Đổi ca | 15, 23 | Đổi sang 09h–18h. Ngày không chốt giữ 0 công. Ngày có đủ hai chốt chuyển từ 420 lên 480 phút và hết đi muộn. |
| Tăng ca | 16, 22 | 18h–20h ghi 120 phút tăng ca. Số phút ca chính vẫn tách riêng. |
| Làm theo chế độ | 18 | Đi muộn và về sớm 15 phút mỗi chiều được miễn, giữ 450 phút làm việc. Lý do chung chỉ tồn tại khoảng 1,35 giây. Đã kiểm tra gỡ xong, không có đơn nào của người khác dùng lý do này. |

## Khác biệt và cách kiểm tra

Trial 1196 ghi nửa ca sau là 0,5 ngày đề nghị và 0 ngày theo ca. Trên 1197 lịch ghi 0XN. Trial hiện bật cả hai tùy chọn chặn, dù hai đơn đã được ghi nhận. HOFF vẫn tôn trọng các tùy chọn chặn, ngày ngoài thời gian làm việc và kỳ đã chốt. Khi được phép chọn ca trên ngày không có ca, giữ thời lượng trên đơn, ghi 0 ngày theo ca. Kiểm tra lại lịch lúc trình và duyệt. Không ghi dòng tính lương hay trừ phép. Trên PostgreSQL tách biệt đã thử tạo, sửa, duyệt, hủy và kiểm tra ký hiệu chỉ xuất hiện sau duyệt.

HOFF hiển thị giờ, mẫu Trial 556 hiển thị công. Lịch HOFF hiển thị giờ làm thêm hoặc tăng ca được duyệt khi ngày không có giờ thường. Khi đã đủ ca thì không cộng giờ làm thêm vào giờ thường. Ngày đổi ca không có chốt dùng ×ĐC. Vắng mặt một phần không có chốt dùng màu vàng, còn đi muộn có chốt thực dùng màu đỏ.
