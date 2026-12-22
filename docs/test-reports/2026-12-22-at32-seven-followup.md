# Chấm công và đơn từ · Đối chiếu bổ sung ngày 22/12/2026

So sánh 1Office Trial và Helios cục bộ bằng Google Chrome, cùng hồ sơ HELIOSOFFICIAL. Chỉ xem và thao tác trên biểu mẫu chưa lưu ở Trial. Helios dùng phiên quản trị và quyền giả lập, dịch vụ thực trên PostgreSQL tạm cho phép, chốt và nghỉ bù. Báo cáo làm thêm dùng dịch vụ thật với nguồn dữ liệu kiểm thử. Không thay đổi production, không sửa AT-33.

## AT-32 và AT-38 · Nhập Excel

- [Máy chấm](https://trial.1office.vn/apps/timekeep-attendance-machine) có 13 máy. Đã xem menu máy QAAT322212, mã địa điểm 32212. Biểu mẫu ánh xạ ban đầu gồm Loại máy, Tải từ ngày, Mã máy, Tên địa điểm và Mã địa điểm lần lượt từ A đến E.
- [Tự động chấm công](https://trial.1office.vn/apps/timekeep-attendance-full) có 172 bản ghi. Các cột A, B, C lần lượt là mã nhân sự, ngày bắt đầu và kết thúc.
- Cả hai bắt đầu từ hàng 2, để trống hàng cuối. Khi chọn lại một trường, Trial vẫn cho thấy các trường đã chọn ở dòng khác. Chrome QA đã mở danh sách đầu và xác nhận đủ 14 và 3 lựa chọn. Đã thử chọn tệp. Helios vẫn kiểm tra ánh xạ trùng trước khi ghi.
- Kiểm thử Helios đã có xuất 501 máy sau lọc và tự chốt ca sáng theo vị trí với hai lượt không hướng (230 phút). Chưa có tệp trên 500 máy của Trial. Chưa xác minh tự chốt có hướng Ra rõ ràng, nhiều cặp hoặc kèm giải trình trên cùng ca. Không sửa thuật toán chốt theo suy đoán.

## AT-34 và AT-35 · Phép

- [Bảng phép](https://trial.1office.vn/apps/timekeep-furlough-furlough?s=QA) có ba nhân sự QA ở kết quả năm. [Hồ sơ 13165](https://trial.1office.vn/apps/timekeep-furlough-furlough/detailperson?personnel_id=13165) áp dụng cài đặt 1, kỳ 01/07/2026 đến 30/06/2027, tổng tồn 2, sử dụng 0, hết hạn 1, còn 1. Đã thêm dấu sao cho tháng hiện tại theo thứ tự kỳ do API trả về. Chrome QA hiện 12/2026*.
- [Cài đặt](https://trial.1office.vn/settings/timekeep-furlough-settings-general) có ví dụ chốt ngày 15, cấp ngày 7, thử việc 21/05 và chính thức 21/07. Các mức truy lĩnh 3, 2 hoặc 0 đã có kiểm thử. Kiểm thử hiện có cũng bao gồm ca hỗn hợp, hợp đồng mới giữa tháng, nghỉ 29 và 30 ngày qua tháng 2, thứ tự chọn quy tắc và hạn ứng. Chưa có cùng dữ liệu và chính sách trên Trial để kết luận cho mọi tổ hợp.
- Trên tab mới, tắt thâm niên và ứng phép. Khi bật ứng phải chọn một trong năm chế độ. Số phép ứng và số tháng ban đầu trống. Chỉ yêu cầu số phép cụ thể khi chọn Tùy chỉnh. Không sửa dữ liệu cũ. Helios hiểu số tháng trống là không cần thời gian chờ, gửi 0 cho API. Chưa xác minh cách Trial lưu giá trị trống. Chính sách tắt ứng vẫn cần mã hợp lệ trong API, mặc định năm khi chưa chọn.
- Chrome QA thử thêm tab, nhân bản hạn theo quý, nhân bản hạn tùy chỉnh, lưu và tải lại 1,25 ngày sau 2 tháng. Khi xóa mức của bản sao rồi lưu ở tab khác, biểu mẫu chuyển đúng về tab thiếu mức và chặn lưu.

## AT-37 · Chốt tay và công ăn

Trên [bảng 552](https://trial.1office.vn/apps/timekeep-attendance-attendance?month=12&year=2026&view_id=552) mở menu ô công, chọn Cập nhật chốt vân tay. Trial có hai cấp thêm ngày và thêm giờ, hướng vào hoặc ra có thể bỏ trống. [Báo cáo công ăn](https://trial.1office.vn/apps/timekeep-attendance-meal?month=12&year=2026&view_id=552) có ba tab, số liệu QA là 7|0.

Helios vẫn nhận yêu cầu một ngày. Có thể gửi thêm tối đa 30 ngày trong cùng giao dịch, kiểm tra kỳ, trùng ngày, trùng giờ, nguồn và dữ liệu cũ trước khi ghi. Nhật ký riêng cho mỗi ngày thay đổi, gọi tính lại một lần. Mốc 31 ngày là giới hạn Helios. Khóa kỳ công ty vẫn chặn sửa. Bảng mẫu đã chốt giữ số liệu công ăn đến khi mở chốt.

Chrome QA dùng ô công và hộp thoại thật với bảng mẫu giả lập đã chốt. Thêm 09h17 ngày 18/12, 09h17 và 17h45 ngày 19/12. Đọc lại đủ ba chốt, chặn giờ trùng ngày 19, gỡ dữ liệu và xác nhận bốn bản ghi nhật ký. Chưa xác minh trên Trial kết quả công ăn khi thay chốt trên ngày đủ điều kiện ăn.

## AT-39 · Báo cáo làm thêm

| Bộ lọc Trial | [Đơn làm thêm](https://trial.1office.vn/timekeep-report-report/overtime) | [Thực tế](https://trial.1office.vn/timekeep-report-report/overtimereal) |
| --- | --- | --- |
| Tháng 12/2025 | 15 dòng | Không dùng để kết luận |
| 01/12/2025 đến 01/01/2026 | 0 dòng | Không dùng để kết luận |
| 01/12/2025 đến 31/01/2026 | 3 dòng tháng 1, lần lượt 2, 1 và 2 giờ | 18 dòng, gồm cả 15 dòng tháng 12 |

Helios giới hạn báo cáo đơn theo năm của ngày kết thúc, cả khi một đơn chứa nhiều khoảng vắt năm. Lũy kế tính cả năm đó. Có nhắc phạm vi trên màn hình. Không cắt kỳ của báo cáo thực tế. Chrome QA xuất hai file, đọc lại bằng ExcelJS. Báo cáo đơn có 03/01/2026 một giờ, lũy kế một giờ. Báo cáo thực tế có cả 05/12/2025 và 03/01/2026, mỗi ngày một giờ. Chưa rõ lý do riêng đơn QA 551 không hiện khi lọc riêng năm 2025 trong lần thử trước. Không loại đơn hợp lệ của năm trước khi lọc riêng năm đó.

## LV-41 · Ngày nghỉ và nhập nghỉ bù

- Đã xem [ngày nghỉ](https://trial.1office.vn/apps/timekeep-attendance-desist), [bảng nghỉ bù](https://trial.1office.vn/apps/timekeep-furlough-compensatory) và [cài đặt](https://trial.1office.vn/settings/timekeep-furlough-settings-compensatory_settings). Trial có lịch ngày 02/09/2024 trùng phạm vi chung và riêng. Chưa thể xác nhận ưu tiên nhóm giao nhau hoặc thời điểm chạy tác vụ chốt nền. Lối tắt vẫn lưu trên trình duyệt.
- Trial cho thêm Ghi chú ngoài mã nhân sự (A), số giờ (C), ngày (B). Trial hiện hàng 2 đến 4 trong phiên này. Helios để trống hàng cuối để tránh bỏ sót dữ liệu khi dùng tệp dài hơn. Giới hạn 200 dòng, 5 MB, ghi chú 500 ký tự.
- Chrome QA đã thử cảnh báo thiếu tệp, chọn tệp, xem trước, nhập và kiểm tra số dư. Thử tiếp cột D bằng chuột và bàn phím. Đã sửa menu bị cắt ở đáy màn hình. Dòng ngày 20/12/2026 cộng 1,25 giờ, hiển thị số dư từ 6,3 lên 7,5 do làm tròn một chữ số. Có đúng một giao dịch với ghi chú thử. Tệp ba cột vẫn hoạt động. Thử trùng cột và ghi chú quá dài.

## Kiểm chứng

- Nền e2bd466. Kiểm tra kiểu web và API đạt. 2.512 kiểm thử API, 158 kiểm thử HTTP, 208 kiểm thử web đạt. ESLint có 84 cảnh báo, 0 lỗi.
- Chạy migration từ đầu trên DB riêng, phát lại 17 đơn và 26 lượt tính công, chạy kiểm tra tích hợp LV-41 gồm nhập, phạm vi, chốt, mở và tự chốt. Đã dừng ba máy chủ thử và dọn hai DB tạm.
- GitNexus đánh giá tổng thể CRITICAL do ảnh hưởng đến 29 luồng, gồm báo cáo, quản lý phép và nhập nghỉ bù. Đã kiểm tra diff và chạy lại các bộ kiểm thử. Không đổi schema hoặc thêm route.
- Xem thêm [kiểm chứng sáu mục](2026-12-22-at32-39-trial-six.md) và [cấu hình nghỉ bù](2026-12-22-lv41-parity.md).
