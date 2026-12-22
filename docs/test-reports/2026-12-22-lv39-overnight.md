# LV-39 · Quỹ nghỉ bù qua đêm và qua tháng

## Đối chiếu trên Chrome ngày 22/12/2026

Dùng hồ sơ QA Quỹ Bù Liên Năm trên [Trial](https://trial.1office.vn/apps/timekeep-furlough-compensatory/detailperson?personnel_id=13155). Trước thử, tháng 11 còn 2,5 giờ. Tháng 12 đầu kỳ 2,5 giờ và cuối kỳ 3 giờ. Lịch sử có bốn giao dịch. Hai ngày thử chưa có chốt. Không thay chính sách hoặc dữ liệu nhân sự khác.

[Đơn 549](https://trial.1office.vn/apps/approval-overtime-overtime/view?ID=549) chọn Nghỉ bù và Chốt Có, 23h ngày 30/11 đến 1h30 ngày 01/12. Từ bảng QA 556, nhập chốt bằng tay và để trống Loại chốt, mở lại kiểm tra. Không có ca vào ngày bắt đầu. [Phân ca dự phòng 1096](https://trial.1office.vn/apps/timekeep-attendance-assign/view?ID=1096) chỉ có một người và một ngày, đã chọn Không duyệt khi thấy quỹ vẫn phát sinh.

| Chốt 30/11 | Chốt 01/12 | Chốt vào, ra trên báo cáo Trial | Số giờ thực tế |
| --- | --- | --- | --- |
| 22:50, 23:45 | 00:15, 01:45 | 22:50 - 01:45 01/12 | 2,5 |
| 22:50, 23:45 | 00:15 | 22:50 - 00:15 01/12 | 1,25 |

Với bốn chốt, lịch sử tăng đúng một dòng Đơn làm thêm +2,5 giờ ngày 30/11, hết hạn 31/03/2027. Tồn cuối tháng 11 và đầu tháng 12 cùng tăng lên 5 giờ. Tồn cuối tháng 12 lên 5,5 giờ. Hoàn duyệt làm số dư trở về mức ban đầu. Khi thử ba chốt, đã chờ dòng cũ biến mất khỏi báo cáo rồi duyệt lại. Báo cáo và quỹ cập nhật vào các thời điểm khác nhau.

Với ba chốt, lịch sử hiện +1,3 giờ cho đơn 549 ngày 30/11, hạn 31/03/2027. Bảng công sau tính lại có 3,8 giờ cuối tháng 11. Chi tiết nghỉ bù có 3,8 giờ đầu tháng 12 và 4,3 giờ cuối tháng. Khoản thủ công +1,25 và -0,75 vẫn giữ nguyên trên bảng công tháng 12.

Sau thử, hoàn duyệt và chọn Không duyệt cho đơn 549. Mở lại từng ngày, hai ô nhập giờ đều trống. Báo cáo làm thêm thực tế hết dòng thử. Lịch sử quỹ còn đúng bốn dòng ban đầu. Bảng công sau tính lại có 2,5 giờ cuối tháng 11, đầu tháng 12 là 2,5 và cuối tháng 12 là 3. Hai hồ sơ 549 và 1096 còn lịch sử Không duyệt trên Trial.

## Helios

- Trước sửa, bốn kiểm thử mới thất bại. Khi có ba chốt, chế độ đầu/cuối chỉ tính 45 phút. Báo cáo phụ thuộc vào cặp giờ trên ngày công nên có thể trống khi thiếu ca.
- Dùng chung phép ghép chốt cho quỹ và báo cáo nghỉ bù qua đêm yêu cầu chốt. Bảo lưu mốc thật để hiển thị, giới hạn số phút theo khoảng được duyệt. Chỉ nối mốc lẻ trong khoảng duyệt vào cặp đã giao với đơn. Giữ nguyên cách xử lý chốt có nhãn và chế độ từng cặp. Chế độ từng cặp được kiểm thử riêng trên Helios, không đổi cấu hình chung trên Trial.
- Giữ số phút thực tế trong kết quả tính công. Khi duyệt và đồng bộ quỹ, quy đổi riêng giờ nghỉ bù qua đêm yêu cầu chốt theo nấc 0,1 giờ gần nhất. Đây là quy tắc suy ra từ hai mẫu trên. Chưa xác nhận các ngưỡng lẻ khác trên Trial. Không áp dụng cho khoản nhập tay, đơn cùng ngày, gia hạn ca hay ngày có nhiều dòng nghỉ bù khác loại gộp chung. Xem thêm [đối chứng nhập tay](2026-12-21-at34-39-lv39.md).
- Dùng API, quyền xem, phạm vi nhân sự và nhật ký hiện có. Không đổi giao diện, lược đồ dữ liệu hoặc cấu hình production.
- PostgreSQL tạm chạy kịch bản `apps/api/test/attendance-approval.integration.cjs` với 17 đơn và 26 lần tính lại trước khi thử LV-39. Đơn nghỉ bù không có ca cho 150 phút khi duyệt, 75 phút khi bỏ mốc cuối, vẫn 75 phút khi tính lại và 0 sau hủy. Quỹ tương ứng 2,5 → 1,3 → 1,3 → 0 giờ. Duyệt trực tiếp một đơn ba chốt mới cũng ghi 1,3 giờ. Kiểm tra trực tiếp báo cáo chỉ lọc 30/11, nguồn phút theo ngày, số giờ thêm tháng 11, số dư đầu tháng 12 và không cộng lặp trong tháng 12.
- Đạt 2.471 kiểm thử API trong 269 bộ và 154 kiểm thử đầu cuối trong 23 bộ, typecheck API và ESLint. Không thay đổi giao diện nên không thực hiện kiểm thử trình duyệt Helios. Đã đối chiếu dữ liệu dịch vụ thật trên PostgreSQL tạm với các màn hình Trial.
