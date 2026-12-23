# LV-41 · Lịch chốt quỹ nghỉ bù

## Phạm vi quan sát trên 1Office Trial

Trên Chrome, [cài đặt nghỉ bù](https://trial.1office.vn/settings/timekeep-furlough-settings-compensatory_settings) đang để Thủ công và quản lý tất cả. Khi chọn nháp Tự động ở [lần đối chiếu trước](2026-12-23-at34-three-trial.md), hướng dẫn nêu ví dụ kỳ kết thúc ngày 31 và đặt 5 ngày thì chốt ngày 05 tháng sau. Màn hình không có trường chọn giờ.

Đợt này kiểm tra lại cài đặt và lịch sử. Cả 7 bản ghi là thay đổi cài đặt. Bộ lọc tác vụ chỉ có tạo mới, sửa, xóa, chuyển trạng thái. Các dòng đã xem ở trang đầu [bảng tháng](https://trial.1office.vn/apps/timekeep-furlough-compensatory_month) tháng 11 và 12 đều chưa chốt. [Hồ sơ QA 13155](https://trial.1office.vn/apps/timekeep-furlough-compensatory/detailperson?personnel_id=13155) có 13 kỳ từ tháng 12/2025 đến tháng 12/2026 đều chưa chốt. Không thay đổi chế độ dùng chung vì sẽ tác động ngoài nhân sự QA. Các quan sát này không cho biết giờ chạy thực tế của tác vụ nội bộ 1Office.

## Xử lý trên Helios

Trước đây lịch chốt phụ thuộc giờ khởi động worker, có thể chậm gần một giờ sau khi đổi ngày. Nay worker bắt buộc nạp dịch vụ chốt. Khi hoạt động bình thường, worker kiểm tra ở nhịp phút đầu sau khởi động và khi sang ngày mới theo Asia/Ho_Chi_Minh. Trong cùng ngày, kiểm tra lại sau một giờ để nhận thay đổi cấu hình. Nếu lỗi thì thử lại ở nhịp phút kế tiếp. Không chạy chồng khi lần trước còn bận. Giữ nguyên lịch cấp phép năm và quy tắc xác định kỳ đủ hạn.

Dùng ngày cấu hình làm tiêu chí nghiệm thu. Nhịp phút là lựa chọn vận hành của Helios. Không cam kết mốc chạy trùng từng phút với 1Office.

## Kiểm thử

- Hai kiểm thử tái hiện thiếu lượt chạy trước sửa. Kiểm thử worker sau sửa bao gồm đổi năm, lỗi tạm thời, tác vụ kéo dài, nhịp theo giờ và dừng timer.
- Trên PostgreSQL riêng, chạy migration và `attendance-approval.integration.cjs` rồi `lv41-days-off.integration.cjs`. NestJS khởi tạo bộ lập lịch thật với đồng hồ mô phỏng, dịch vụ nghỉ bù và DB thật. Các tác vụ phép năm khác được cô lập. Không khởi chạy toàn bộ hàng đợi production.
- Thủ công không chốt khi đến hạn. Ở chế độ tự động 5 ngày, kỳ tháng 11/2026 còn mở lúc 23h59m17 ngày 04/12. Đã chốt lúc 00h00m17 ngày 05/12. Lượt kiểm tra sau một giờ không tạo thêm bản ghi chốt, chỉ một audit cho kỳ và quỹ đó. Sau hoàn chốt, chạy lại ngày 06/12 vẫn mở. Đã xóa DB thử.
- Không sửa UI, không chạy lại Chrome Helios trong đợt này. Xem [đối chiếu giao diện và nghiệp vụ](2026-12-22-lv41-parity.md) và [thử nhập tệp](2026-12-22-at32-seven-followup.md).

## Kiểm tra API

Bộ kiểm tra backlog chỉ quét tệp có đuôi `.controller.ts`. Tách lớp điều khiển khỏi dịch vụ, giữ nguyên sáu đường dẫn và phương thức, các quyền và DTO. Bổ sung kiểm thử HTTP với guard phân quyền thật, giả lập đăng nhập, danh mục quyền và dịch vụ. Kiểm tra quyền xem bảng, từ chối năm đường dẫn quản lý với người chỉ được xem và từ chối dữ liệu sai kể cả khi có quyền quản lý.
