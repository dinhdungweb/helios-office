# CT-16, CT-17, CT-18 · Chiều rộng cột khi kéo cửa sổ Chrome

## Phạm vi

Mở Trial, production `e2e1312` và QA trong cùng hồ sơ Chrome. Hai danh mục không lọc trên Trial có 79 phụ cấp và 27 hình thức lương, trên production có 8 và 3. Khi mở ở 1440 × 900 px, Production chia 1000 px, còn Trial chia 994 px do thanh cuộn. Sai lệch từng cột tiếp tục tồn tại sau khi thu hẹp vì giới hạn dưới được tính lúc mở trang.

## Cách sửa

- Giữ chỗ thanh cuộn bằng CSS ở chiều cao có cuộn trên hai danh mục Trial. Khi tăng chiều cao, dùng lại toàn bộ chiều rộng nếu bảng thực sự vừa khung. Mốc số đo nền lần này gồm phần ngoài bảng 143 px, 28 hoặc 80 hàng kể cả tiêu đề, mỗi hàng 45 px và đường viền 1 px. Nếu Trial đổi số bản ghi hay lọc khác, chiều cao làm mất thanh cuộn có thể khác. Không đưa hàng giả vào bảng.
- Giữ phần lẻ 1/64 px của Chrome khi tính giới hạn ban đầu và tỷ lệ. Dồn phần dư vào cột cuối có thể giãn, giữ cột chọn 50 px. Lịch sử và chi tiết dùng cùng quy tắc. Không đổi nghiệp vụ, quyền, dữ liệu hay xuất Excel.
- Kiểm thử hồi quy đối chiếu từng cột, giữ mốc mở ban đầu và xác nhận tổng không bị hụt khi kéo hẹp rồi kéo rộng.

## Đối chiếu trên QA

Tại 1440 × 900 px, thứ tự từ trái sang phải.

| Danh mục | Chọn | Tên hoặc mã | Chịu thuế hoặc tên | Số tiền | Trạng thái |
|---|---:|---:|---:|---:|---:|
| Loại phụ cấp | 50 | 417.46875 | 119.265625 | 218.671875 | 188.59375 |
| Hình thức lương | 50 | 226.703125 | 360.71875 | 131.46875 | 225.109375 |

- Hai danh mục, mỗi trang 60 trạng thái khi mở lần lượt từ 1440, 390, 1024, 1366, 1440 và 2560 px. Đã kiểm tra từ 360 đến 2560 px, cả lúc sát ngưỡng cuộn ngang, đổi riêng chiều cao và trở về ban đầu. Khớp 600/600 độ rộng sau khi trình duyệt cập nhật.
- Hai lịch sử và hai chi tiết có dữ liệu, mỗi trang 23 trạng thái. Tạo một bản ghi thử cho mỗi loại trên môi trường tách biệt, kiểm tra thông báo và mở chi tiết. Đã đối chiếu theo Trial 4011 và 4012. Cùng một nhãn tạo mới trên Trial có lần được khởi tạo ở 90.75 px thay vì 87.375 px. Khi đo lại theo kích thước thường gặp 87.375 px, từng cột khớp. Helios dùng mốc ổn định.
- Cài đặt chung và hai biểu mẫu Import, mỗi trang 23 trạng thái, cùng hai dòng A/B. Nút và vị trí dọc hai trường lệch tối đa 0,3 px sau khi Trial hoàn tất sắp xếp. Đã trả kích thước về mặc định và dừng QA.
- Đạt 51 kiểm thử web, 202 kiểm thử chính sách giao diện, kiểm kê tính năng strict và build web.
