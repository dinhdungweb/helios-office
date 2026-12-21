# CT-16, CT-17, CT-18 · Nút cuối biểu mẫu khi đổi kích thước cửa sổ

## Số đo tham chiếu

Mở 1Office Trial và production 282df7b trong Chrome HELIOSOFFICIAL. So sánh cùng trạng thái ghép hai dòng bắt buộc vào cột A, B. Đo x, y, chiều rộng và chiều cao CSS bằng getBoundingClientRect sau khi bố cục ổn định. Giữ nguyên phần lẻ khi so sánh.

- Ở 390 × 844 px, Trial đặt nút Cập nhật tại (262, 798.3125) còn Helios tại (262, 798). Hai hàng bắt buộc của Trial cao 52.65625 px mỗi hàng. Helios dùng 53 px và khoảng sau phần ghép cột ngắn hơn 1 px.
- Khi xuống dòng, trên Trial nút Hủy bỏ giữ lề trái 10 px và cao 36 px. Trên Helios nút này mất lề trái và chỉ cao 34 px. Mốc chuyển hàng đo được khi thu từ 488 xuống 487 px.
- Khi đủ chỗ, nút Cập nhật trên Trial rộng 99.390625 px. Chiều rộng tự nhiên trên Helios là 98.578125 px, làm thay đổi vị trí nút kế bên.

## Thay đổi và phạm vi

Dùng chiều cao chưa làm tròn của từng dòng bắt buộc, lề và chiều rộng nút theo mẫu. Cho phép cuộn phần nhập liệu độc lập với thanh nút. Giữ giới hạn chiều rộng khi thiếu chỗ. Thành phần nhập dùng chung chỉ thêm phần bao nội dung cho hai danh mục hợp đồng. Không thay đổi luồng nhập Ngạch bậc lương, quy tắc kiểm tra Excel, API, phân quyền hay dữ liệu nghiệp vụ.

## Kiểm thử trên QA

| Màn hình | Số trạng thái | Nội dung |
|---|---:|---|
| Cài đặt chung | 23 | Nút Cập nhật |
| Import loại phụ cấp | 58 | Cập nhật và Hủy bỏ |
| Import hình thức lương | 58 | Cập nhật và Hủy bỏ |
| Hai danh mục | 120 | 600 độ rộng cột |
| Hai lịch sử, hai chi tiết | 92 | 460 độ rộng cột |

Đo 255 lượt nút, gồm 23 + 2 × 58 × 2. Tọa độ và kích thước khớp từng giá trị trong bộ đo. Đã thử từ 360 đến 1440 px, cao từ 480 đến 1024 px, kể cả 390 × 844, 487–488 px và đổi riêng chiều cao. Khi kéo rất nhanh Trial có thể cần sắp xếp lại trước khi đo. Bảng có dữ liệu được đo khi đã khởi tạo cột. Một lượt đầu đo quá sớm ở danh mục phụ cấp được kiểm tra lại toàn chuỗi sau khi tải xong. Khớp 1.060/1.060 số đo cột với mốc ổn định trong [biên bản trước](2026-12-21-ct16-18-column-widths.md).

Đã thử phím Tab tới hai nút ở 390 px, thêm và xóa dòng ghép nháp, Hủy bỏ về danh mục và Escape đóng menu. Đã nhập hai tệp trên QA ở 390 px, mỗi tệp báo thành công một dòng rồi mở chi tiết. Đã dừng môi trường thử. Kiểm thử cục bộ đạt 51 bài web, 202 bài chính sách UI, kiểm kê tính năng nghiêm ngặt và build web. CT-16 đến CT-18 giữ trạng thái done.
