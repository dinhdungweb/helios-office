# AT-24 · Tám loại đơn từ lịch cá nhân, 30/12/2026

## Cách đối chiếu

Dùng Chrome HELIOSOFFICIAL mở Công cá nhân trên 1Office Trial, chọn ngày 15/12, mở Tạo đơn, kiểm tra lần lượt tám hộp thoại. Trên Trial dùng chức năng tạo hộ chỉ cho QA_AT27_CTRL_1212, ghi mô tả QA RQ22. Kiểm tra quyết định ở hai bước và đọc bảng QA AT27 MEETINGS 1312, mã bảng 553, tháng 12/2026. Bảng này chỉ có một hồ sơ. Trên HOFF dùng hai phiên Chrome với tài khoản nhân viên và người phụ trách duyệt trên cơ sở dữ liệu QA độc lập.

## Đơn và kết quả

Đơn vị của bảng Trial là công và ký hiệu. HOFF ghi giờ thực, giờ làm thêm, phép và vi phạm riêng. Nhân sự trên Trial không có ca cơ sở vào nhiều ngày thử. Nhân viên HOFF có ca QA8 từ 08h đến 17h, nghỉ trưa một giờ. Không lấy các con số khác đơn vị hoặc khác lịch làm bằng chứng hai hệ thống cho cùng kết quả.

| Đơn | Trial, tháng 12 | HOFF QA, sau khi duyệt |
| --- | --- | --- |
| Checkin/out | 324, 14/12, bổ sung Ra 17h, không phạt, 0IO | Có giờ vào 08h, bổ sung giờ ra 17h. Từ thiếu chốt thành 480 phút. |
| Xin nghỉ | 1196, nửa ca sau 30/12, yêu cầu 0,5 ngày, theo ca 0 | 15/12 hưởng 1 ngày phép. 08/12 ghi đúng nửa ca sau, 240 phút và 0,5 ngày. |
| Vắng mặt | 342, 16/12 từ 08h đến 09h, tính công, không chốt, 0 giờ theo lịch | Với chốt 09h–17h, từ muộn 60 phút và 420 phút làm việc thành không muộn và 480 phút. |
| Làm thêm | 553, 17/12 từ 17h đến 19h, tính công, 0.25+ | Giữ 480 phút chính và cộng 120 phút làm thêm. |
| Công tác | 139, 18/12 từ 08h đến 17h, 1CT | Ngày không có chốt được tính 480 phút. Chi tiết hiển thị đủ hai giờ. |
| Đổi ca | 10/12 quá hạn hai ngày, 29/12 không có ca gốc. Trial từ chối cả hai, không có mã đơn. | 21/12 đổi QA8 sang QA9, chốt 09h–18h, từ muộn 60 phút thành 0 và được 480 phút. Thử thay lịch ngày 29 khi đang chờ, máy chủ chặn duyệt, giữ lịch mới. Trả về đúng ca gốc rồi duyệt được. |
| Tăng ca | 120, 22/12, C99 từ 18h đến 20h, 1T | QAOT cộng 120 phút. Chi tiết nêu mã ca, giờ, kiểu, yêu cầu chốt và lý do của từng dòng. |
| Làm theo chế độ | 60, 23/12, 15 phút mỗi chiều, 0CĐ | Đi muộn 15 phút được miễn vi phạm, giờ làm giữ 465 phút. |

Cả 7 đơn tạo hộ đã hoàn duyệt hai bước. Trạng thái về Chờ duyệt. Lúc 21h26 bảng 553 chỉ còn 0V ngày 10/12 như ban đầu. Không thay quy trình, thời hạn nhận đơn hay lịch phân ca để vượt điều kiện của Trial.

## Giao diện, phân quyền và kiểm thử

- Đo hộp thoại ở chiều rộng màn hình 1920 px. Theo thứ tự bảng trên, chiều rộng lần lượt là 1286, 794, 1063, 98% màn hình, 626, 1178, 1416 và 582 px. Giới hạn chiều cao theo cửa sổ. Ở 390, 768 và 1280 px, kiểm tra 24 lượt trên trình duyệt QA. Không tràn ngang thân biểu mẫu. Nút Cập nhật cách phải 8 px, thanh cuối không chồng lên thân. Bảng làm thêm nhiều cột cuộn ngang trong vùng riêng.
- Trên lịch chỉ có Hủy bỏ và Cập nhật. Trang Đơn từ riêng vẫn lưu nháp. Danh mục, lý do, các trường bổ sung và yêu cầu mô tả lấy theo cấu hình của HOFF. Không sao chép các trường thử, dữ liệu người dùng hay quy trình của Trial.
- HOFF đã gửi tám loại từ trình duyệt, duyệt bằng tài khoản được phân công. Lượt kiểm tra bổ sung gồm bốn đơn gửi bằng Chrome và bốn đơn qua API. Với mỗi loại, nhân viên và người duyệt cùng đọc được chi tiết. Nhân viên tự duyệt nhận HTTP 403 ở cả tám lần và trạng thái vẫn chờ. Sau duyệt hộp chờ còn 0.
- Gửi thẳng và gửi từ nháp bị từ chối với HTTP 400 khi thiếu giờ công tác, thiếu lý do từng ca tăng hoặc thiếu một chiều bắt buộc theo chế độ. Bản nháp còn nguyên và không tạo bước duyệt. Giữ luồng đổi với đồng nghiệp và hai ngày tách biệt với đổi ca trực tiếp.
- API build và 189 kiểm thử trong 12 bộ đạt. TypeScript web và ESLint các tệp thay đổi đạt. Chạy `apps/api/test/attendance-approval.integration.cjs` trên PostgreSQL thử đã chạy migration, gồm 26 đơn, 28 lần tính lại, kiểm tra từ chối, hủy, phục hồi, quyền và nhật ký. Kiểm tra riêng LV-39 sau phần này.
- Phiên nhân viên BASIC trước đó đã mở được tám hộp từ lịch dù không có menu Đơn từ. Xem mục AT-09, AT-12, AT-24, AT-25 ngày 30/12 trong nhật ký tiến độ. Đợt này các quyết định Trial được đo bằng phiên tạo hộ. Chưa xác minh lại trực tiếp việc gửi bằng tài khoản BASIC và chưa có đổi ca hợp lệ trên Trial. Không gửi đơn trên dữ liệu nhân sự production.
