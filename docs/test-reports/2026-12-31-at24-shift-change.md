# AT-24, AT-22, LV-19, LV-33 · Lịch nhân viên và đơn đổi ca

## Kết quả hậu kiểm ngày 31/12/2026

Bản `e8e2323` đã triển khai lúc 08h51 giờ Việt Nam. Web, API và worker cùng mã. Cơ sở dữ liệu, Redis và worker đều hoạt động. Năm tệp JavaScript và CSS kiểm tra qua tên miền công khai khớp bản dựng. Truy cập API đơn từ khi chưa đăng nhập trả 401.

Chrome HELIOSOFFICIAL. Trial có vùng hiển thị 1920 × 847 px và HOFF production 1920 × 791 px. Hộp cao nhất ở mỗi bên chiếm khoảng 98% chiều cao cửa sổ. Ngày trong bảng là ngày chọn ở lịch HOFF. Cả tám hộp nhận đúng ngày, không tràn ngang, không còn liên kết cấu hình và có hai nút Hủy bỏ, Cập nhật. Cập nhật cách mép phải 8 px. Đã hủy cả tám.

| Đơn | Ngày | Trial (px) | HOFF (px) |
|---|---|---|---|
| Checkin/out | 14/12 | 1286 × 777 | 1286 × 775 |
| Xin nghỉ | 15/12 | 794 × 830 | 794 × 775 |
| Vắng mặt | 16/12 | 1063 × 779 | 1063 × 775 |
| Làm thêm | 17/12 | 1882 × 830 | 1882 × 775 |
| Công tác | 18/12 | 626 × 830 | 626 × 775 |
| Đổi ca | 21/12 | 1178 × 557 | 1178 × 557 |
| Tăng ca | 22/12 | 1416 × 830 | 1416 × 775 |
| Làm theo chế độ | 23/12 | 582 × 683 | 582 × 683 |

Ở chế độ Chính mình, độ rộng các ô từ trái qua phải là 224, 317, 159, 383 px. Ở chế độ Người khác, hộp rộng 1236 px, cao 557 px, các ô rộng 271, 271, 162, 230 và 200 px. Các số đo khớp Trial. Một dòng không có thanh cuộn thừa. Thêm dòng thứ hai cuộn dọc thêm 95 px, bỏ dòng trở về ban đầu. Thử chọn hai ca, bỏ một, chọn từng giá trị đặc biệt, mở danh sách đồng nghiệp. Đều hủy trước khi gửi.

Sau khi được phép đã xóa đơn 45 rồi lịch 1102. Cả hai liên kết Trial đều báo đối tượng đã bị xóa hoặc không tồn tại. Kiểm tra lại bảng 553 đạt 100%, ngày 10/12 giữ 0V và ngày 29/12 giữ 0. Đã dọn hai tài khoản và hai cơ sở dữ liệu QA tạm ở local. Tài khoản Trial 13155 vẫn khóa. Chưa thử gửi trực tiếp từ BASIC trong đợt này.

## 1Office Trial

Chrome HELIOSOFFICIAL, tháng 12/2026. Đọc lại [bảy đơn thử trước](2026-12-30-at24-eight-requests.md) cùng đơn đổi ca 45. Hộp duyệt của bảy loại ngoài làm thêm rộng 582 px, cao 213 px. Vùng ý kiến 550 × 48 px. Hộp làm thêm bước đầu có thêm thống kê, cao 398 px. Trường chọn cách ghi nhận ở bước cuối phụ thuộc cấu hình và người duyệt.

Mẫu 553 chỉ gồm QA_AT27_CTRL_1212. Ngày 29/12 ban đầu chưa có ca. Tạo phân ca cá nhân 1102 theo ngày cố định, dùng ca có sẵn [JGA] 08h–17h. Sau duyệt lịch, ca nguồn được chọn tự động. Đơn 45 đổi sang BACKOFFICE 09h–18h, lần lượt Chờ duyệt → Đang duyệt → Đã duyệt. Chờ tiến trình tính công đạt 100% rồi đọc ca được tính. Không có lượt chấm nên công vẫn bằng 0.

Hoàn duyệt hai bước, kiểm tra ca được tính trở về [JGA]. Hoàn duyệt tiếp lịch 1102, tiến trình tính lại đạt 100%, ngày 29 về 0 và ngày 10 giữ 0V. Cả hai bản ghi ở Chờ duyệt. Không thay đổi cấu hình, quy trình hoặc chốt chấm công.

Tài khoản 13155 vẫn khóa khi kiểm tra. Nhóm 1117 có Tạo mới ở Đơn từ, không có quyền quản lý hay xem bảng chấm công. Đã xem cấu hình này bằng tài khoản quản trị. Không suy ra kết quả đăng nhập hay gửi bằng BASIC. Đơn 45 do người được phép tạo hộ trên Trial. Chỉ kiểm tra thao tác chọn nhiều giá trị và ba lựa chọn đặc biệt tại ô Ca muốn làm trên Trial, không trình thêm các tổ hợp.

## HOFF

Trước phát hành, mở và hủy tám hộp từ lịch production trên phiên được bàn giao. Tất cả nhận đúng ngày, không tràn ngang và không tạo đơn. Kiểm tra phân quyền ghi, quyết định và tính công bằng tài khoản mới trên PostgreSQL QA riêng, không gán quyền quản trị. Hai phiên Chrome dùng cùng hồ sơ trên hai tên máy cục bộ.

| Loại | ID Trial | Kết quả HOFF QA với ca gốc 08h–17h, nghỉ giữa ca 1 giờ |
| --- | --- | --- |
| Checkin/out | 324 | Bổ sung Ra 17h cho ngày 14, từ thiếu chốt thành 480 phút. |
| Xin nghỉ | 1196 | Ngày 15 được tính 1 ngày phép hưởng lương. Trial thử nửa ca sau, không quy đổi hai hồ sơ thành cùng số ngày. |
| Vắng mặt | 342 | Ngày 16, vắng do việc công ty từ 08h đến 09h, 480 phút, hết muộn. |
| Làm thêm | 553 | Ngày 17 giữ 480 phút chính, cộng 120 phút làm thêm. |
| Công tác | 139 | Ngày 18, 08h–17h, không có chốt, được 480 phút. |
| Đổi ca | 45 | Ngày 21 đổi QA8 sang QA9, chốt 09h–18h, từ muộn 60 phút thành 0 và được 480 phút. Ngày 29 hai ca QA9 và QAOT cùng xuất hiện trong kết quả tính, không có chốt nên 0 phút. |
| Tăng ca | 120 | Ngày 22 giữ 480 phút chính, có thêm 120 phút làm thêm. |
| Làm theo chế độ | 60 | Ngày 23 miễn muộn 15 phút, thời gian làm việc giữ 465 phút. |

Nhân viên và người được phân công đều đọc được chi tiết. Tự duyệt trả HTTP 403 ở cả tám loại, đơn vẫn chờ. Tài khoản được phân công duyệt thành công. Kiểm tra thêm qua Chrome bằng tám đơn khác, đóng hộp duyệt vẫn giữ nguyên trạng thái, thiếu lý do từ chối bị chặn, duyệt bảy và từ chối một. Nhân viên mở lại đúng kết quả từng đơn. Các trường tự cấu hình và tên người duyệt theo dữ liệu của từng hệ thống.

Ở chiều rộng 1920 px, hai chế độ tự đổi và đổi với người khác rộng 1178 và 1236 px. Hàng năm ô ở chế độ Người khác rộng 271, 271, 162, 230, 200 px. Bảng chi tiết có bốn cột rộng khoảng 421, 168, 204, 409 px, tiêu đề cao 34,5 px, dòng một ca 37,5 px. Đơn cũ không có giờ dùng mã và tên đã lưu. Đơn mới lưu giờ nguồn và đích ngay khi lập.

HOFF dùng quy tắc Phân ca hiện có. Nghỉ tuần, Nghỉ thường/Hủy ca và Tự động lấy ca được chọn riêng cho cả ngày. Ngày nhiều ca chỉ thay ca đã chọn, cấm trùng giờ, việc hoán đổi với đồng nghiệp giới hạn một cặp và cần chính người đó xác nhận. Trên QA ngày 24 và 25 sau duyệt thành ngày nghỉ, ngày 28 tự động không có chốt nên không có công. Chưa có phép đối chiếu tính từng tổ hợp này trên Trial.

Đã kiểm tra API, TypeScript, ESLint, kiểm thử web và kịch bản PostgreSQL `apps/api/test/attendance-approval.integration.cjs` gồm 26 đơn và 28 lượt tính lại. Không cần migration.

## Hậu kiểm production

Lúc 08h13 đã xác minh 1aa120f trên web, API và worker. Hai tệp JS và CSS chứa bộ chọn ca tại tên miền công khai khớp từng byte với bản dựng. Chrome 1920 × 791 px mở và hủy tám hộp, ngày đã chọn đúng ở cả tám. Thân biểu mẫu không tràn ngang, nút Cập nhật cách phải 8 px. Trên ngày 29/12 đã chọn hai ca, bỏ một, chuyển sang nghỉ rồi bỏ chọn. Kiểm tra độc lập ba lựa chọn đặc biệt và danh sách đồng nghiệp. Không gửi đơn production.

Khác biệt còn thấy khi dùng quyền quản lý là liên kết cấu hình trường đơn cao 21 px cộng khoảng cách 20 px. Nó làm xuất hiện thanh cuộn dọc rộng 11 px và thu hẹp hàng năm ô còn 268, 268, 160, 228, 198 px. Đã mở lại cả tám hộp trên Trial, không có các liên kết quản trị này. Bản sửa tiếp theo chỉ hiển thị lối tắt cấu hình ở trang tạo đơn riêng khi có quyền. Đã kết xuất 36 trường hợp trong React cho hai điểm vào và hai mức quyền, bao gồm trường bắt buộc có giá trị và liên kết lý do làm theo chế độ. Không thay đổi API, quyền hay nội dung trường đơn.
