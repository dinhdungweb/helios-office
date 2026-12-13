# Kiểm tra phát hành AT-26, AT-27, AT-36 ngày 13/12/2026

## Chrome và 1Office Trial

- Tạo duy nhất QA_AT26_1312_META, hồ sơ 13154, không tạo tài khoản hoặc chứng thư. Trong bản nháp Bảng chấm công, lọc theo mã ra 1. Chữ ký số Chưa tạo và Trạng thái Chưa kích hoạt cùng khớp. Chọn Đã tạo trả 0. Hai danh mục dùng mã 0 và 1 riêng, ngày cấp dùng lịch. Pháp nhân có hai toán tử chứa/không chứa. Lương vị trí có 8 toán tử số, bằng 0 trả 0 hồ sơ. Chọn để trống cũng không trả người này, bỏ dòng lương thì trở lại 1. Chưa đủ để kết luận Trial lọc trường thiếu dòng lương như thế nào.
- Ghi lịch sử nghỉ bù thủ công 3,5 giờ cho chính hồ sơ này. Bảng tháng 12/2026 có tồn đầu 0, thêm 3,5, tổng tồn và thực tế 3,5, chưa chốt. Tháng 1/2027 không có kết quả. Không chốt tháng cho cả công ty, không dùng lần nhập tay để suy ra quy tắc tự động tích lũy liên kỳ. Giữ dữ liệu thử để đối chiếu.
- Xem các lần thử trước về [ca qua đêm](2026-12-12-attendance-overnight-keywords.md), [nghỉ bù](2026-12-12-overtime-request-compensatory-recording.md) và [màn hình quản trị](2026-12-13-attendance-chrome.md).

## Helios QA

- Dùng Chrome cùng hồ sơ. Mở danh sách, menu dòng, Sửa, Danh sách, thêm điều kiện, Hủy, kiểm tra Chi tiết và tab Công thức chấm công. Menu có 100 lựa chọn trong DB thử. Sáu dòng có chiều rộng thực và nội dung đều 550 px. Mã QA cho 3 kết quả, chọn Đã tạo còn 2. Kết hợp Kích hoạt, ngày 13/12/2026, Pháp nhân chứa Helios, lương bằng 1213000 còn 1. Đổi sang 1453000 còn 0 sau khi tải xong. Kiểm tra lại màn hình chi tiết mẫu đã lưu theo ngày cấp có 1 hồ sơ.
- 9 phép thử preview trên ba hồ sơ giả lập, xác minh lưu, đọc lại, mã hóa và dữ liệu không hợp lệ. Thử thêm lương 1213000 đồng, phụ cấp 240000 đồng qua API, kiểm tra bằng, khoảng, trống, hạn chế quyền xem, nhật ký che giá trị. Thử gán, giữ, xóa hai lần và gán lại vùng lương. Không thay đổi dữ liệu doanh nghiệp.
- Lương vị trí dùng tổng các thành phần salary trong kỳ đang hiệu lực, cùng nguồn tách dòng, phân biệt chưa có và số 0. Pháp nhân và thông tin chữ ký lấy từ legalEntity và signatureMetadata trên API quản trị nhân sự. Bỏ qua giữ nguyên, gửi null để xóa. Chỉ lưu trạng thái created hoặc active và ngày issuedOn nếu có. Không cấp chứng thư và không suy ra từ cờ Ký số. Chưa đối chiếu được bản ghi dương có chứng thư thật hoặc pháp nhân, thành phần lương dương trên Trial.
- MEETINGS!HAS_PENALTY dùng cờ có trên dữ liệu đã duyệt nếu có và 0 với hai loại chuẩn như mẫu đã đo. Kiểm thử COUNT và SUM trên bốn dòng ra 10400, gồm một cờ phạt mô phỏng. Chưa thấy nơi cấu hình phát sinh cờ phạt 1 trên Trial, quy trình tạo đơn hiện không phát cờ 1. Không tự suy phạt từ lý do riêng hoặc không lương.

## Phát hành

- Chỉ thay bốn migration thử nghiệm chưa lên main. Phiên bản ô công thức đọc được biểu thức cũ, cờ hợp đồng số ưu tiên giá trị rõ ràng rồi mới đọc boolean cũ, bảng liên kết vùng lương có khóa ngoại, trạng thái nhân sự có CHECK và DTO giới hạn tám giá trị. Giữ nguyên trình triển khai và các migration đã phát hành.
- Bản sao QA cũ có sai lệch migration 20261211060000 của AT-58. Chạy kiểm tra độc lập trên DB sạch từ đúng 122 migration của main 44644e3 rồi áp 17 migration mới. Chính sách additive_sql chấp nhận 17 và Prisma diff rỗng. Không dùng lịch sử migration của DB thử cũ để nâng cấp production.
- 1578 bài đơn vị, 115 tích hợp, 65 kiểm tra UI, 25 kiểm tra triển khai đạt. Typecheck, API build, webpack web đạt. Lint 0 lỗi, 84 cảnh báo.

## Đối chứng bổ sung trên Chrome và DB QA

- Trên Trial đã chốt và hoàn chốt riêng 13154 trong tháng 12. Kiểm tra lại thấy Chưa chốt, 3,5 giờ giữ nguyên. Kỳ 01/2027 không có kết quả cả khi chốt. Hộp thêm lịch sử chỉ nhận nhân sự và số giờ. Cấu hình đang bật, tỷ lệ 1, chốt thủ công, hết hạn tháng 3 năm sau, không ứng trước. Không chỉnh cấu hình chung.
- Bản ghi lương chính P1 ngày 13/12/2026 đã lưu 1.213.000 đồng, xác nhận ở Lịch sử lương thỏa thuận và khi mở dòng điều chỉnh. 13154 chưa có vị trí. Lọc mã kèm Lương vị trí bằng 1213000 hoặc lớn hơn 0 đều ra 0, bỏ giá trị lương ra 1. Danh sách 19 thành phần không có tên Lương vị trí. Không dùng phép thử này để kết luận bộ lọc tính bằng P1.
- Tạo [bản sao 553](https://trial.1office.vn/apps/timekeep-attendance-template/view?ID=553) từ mẫu 551. Chỉ có QA_AT27_CTRL_1212. Tháng 12 tính 100%, cột QA số lý do trả **40111**. Công thức dưới đây đo bốn đơn, tổng cờ phạt bằng 0 và mỗi tên danh mục khớp một lần. Giữ mẫu QA riêng trên Trial để tái kiểm, không đổi 551/552.

```text
=COUNT(MEETINGS!HAS_PENALTY)*10000+SUM(MEETINGS!HAS_PENALTY)*1000+COUNTIF(MEETINGS!REASON,"Ra ngoài không lương")*100+COUNTIF(MEETINGS!REASON,"Lý do cá nhân")*10+COUNTIF(MEETINGS!REASON,"Nghỉ về sớm")
```

- Helios lấy REASON từ hai loại vắng mặt chuẩn Việc công ty và Việc riêng. Bỏ qua reason và kindLabel từ payload. Loại lạ trả null. Chưa có toàn bộ danh mục lý do tùy biến của Trial. Kiểm thử COUNTIF theo hai tên chuẩn với 2 đơn mỗi loại ra 40202. Đó là dữ liệu khác phép đo 40111. Tab từ khóa giữ ba trường Helios bổ sung phía sau chín dòng của Trial.
- Trên DB QA, đơn công ty, cá nhân, công ty có cờ phạt mô phỏng và một đơn nháp ra 10312 với trọng số 10000 cho tổng cờ, 100 cho số đơn, 10 cho Việc riêng và 1 cho Việc công ty. Không lộ chuỗi riêng tư, không tính đơn nháp. Đơn nghỉ bù thử 30 phút ngày 30/11, 180 phút ngày 31/12, 60 phút ngày 01/01. Theo định mức 480 phút, Helios làm tròn xuống theo năm, ra 0,43 và 0,12 ngày. Cấp hai lần vẫn chỉ có hai bút toán. Hoàn hai lần giữ số dư gốc. Giao dịch kiểm thử đã rollback. Phép thử này chưa xác nhận được chuyển tồn và hạn dùng bên Trial.
- Production main 0e87902 có một lần quan sát thấy 502 khi đổi bản lúc 11:04:12. Từ 11:04:37 đến 11:04:58 có ba lần liên tiếp login 200, health 200, DB/Redis/worker up và hai API mới yêu cầu xác thực (401). Đã mở lại Chrome production, phiên dừng ở đăng nhập. Không tạo hồ sơ thử trên production.

- Bản bổ sung REASON đã so sánh từng ô trên Chrome. Chín dòng đầu × năm cột trùng toàn bộ nội dung. Khung rộng 1.298 px, nội dung 1.298 px. Escape đóng hộp thoại và đưa tiêu điểm về Từ khóa. 1.579 kiểm thử đơn vị, 115 tích hợp, 66 UI, typecheck, build API và webpack đạt. Lint 0 lỗi, 84 cảnh báo.
