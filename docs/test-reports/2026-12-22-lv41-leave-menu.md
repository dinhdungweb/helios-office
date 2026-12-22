# LV-41 · Menu Ngày nghỉ trong Chấm công

Ngày 22/12/2026. Nhánh `codex/AT-34-leave-menu` từ `e523bb0`. Không ghi vào Trial hoặc production.

## Đối chiếu Chrome

Dùng cùng hồ sơ Google Chrome trên Trial và Helios chạy Next.js cục bộ. Môi trường thử dùng tài khoản quản trị giả lập, cầu nối HTTP cục bộ gọi trực tiếp service của dự án và PostgreSQL tạm. Việc này kiểm tra giao diện và số liệu, không kiểm tra phiên SSO hay phân quyền thực tế trên production.

| Luồng | Quan sát Trial | Đã thử trên Helios |
|---|---|---|
| Thanh bên | Di chuột mở ba mục theo thứ tự quản lý ngày nghỉ, tổng hợp phép, tổng hợp nghỉ bù. Nhấp trực tiếp mở bảng phép. | Rê qua thanh bên vào mục cuối, chọn đủ ba mục, kiểm tra trạng thái đang chọn và nhấp trực tiếp. Người chỉ có quyền đọc chấm công đi tới danh sách ngày nghỉ. |
| Quản lý ngày nghỉ | Danh sách, tạo mới, ngày tính công, lặp, phạm vi và menu chuột phải | Xem danh sách, mở dấu cộng, thêm dòng, chọn thử vị trí, hủy bỏ. Menu có Sửa, Xóa, Nhân bản, Chi tiết. |
| Bảng tổng hợp phép | Theo năm và tháng | Dùng lại màn hình AT-34. Đã chuyển năm sang tháng, kiểm tra tiêu đề, bộ lọc và bảng. |
| Bảng tổng hợp nghỉ bù | Bảng năm, tháng, chi tiết, lịch sử, Tăng/giảm, Chốt và Hoàn chốt | Đổi kỳ, mở chi tiết từ nhân sự, kiểm tra lịch sử, hộp thoại và cột số. Chốt một trong hai người rồi hoàn chốt bằng giao diện. Người còn lại không đổi trạng thái. |
| Import, Export | Import nghỉ bù, Import tồn đầu kỳ và lịch sử. Mã nhân sự A, số giờ C, ngày B. | Mở ba mục import, thấy lịch sử thử và xác nhận trình duyệt tải file xuất. Tiện ích Chrome chưa cho chọn tệp cục bộ. Chạy riêng hàm đọc trên tệp ExcelJS có ngày Excel 02/11/2026 và 1,25 giờ. Đã kiểm tra từ chối sai năm và trùng cột. |
| Cài đặt | Bật nghỉ bù, cấp chốt, hình thức chốt và các chính sách | Mở cấu hình quỹ thật trong DB thử, xem hình thức chốt, hủy quay lại bảng. Dùng API chính sách làm thêm hiện có, chỉ quản trị hệ thống được sửa. |

## Kiểm tra dữ liệu

Trên DB PostgreSQL trống chỉ dùng cho QA, chạy từ apps/api với DATABASE_URL chỉ đến 127.0.0.1 và tên DB `helios_at22_qa_<số>`. Hai tập lệnh dùng chung dữ liệu và chạy theo thứ tự sau.

```sh
../../node_modules/.bin/prisma migrate deploy
node -r ts-node/register/transpile-only test/attendance-approval.integration.cjs
node -r ts-node/register/transpile-only test/lv41-days-off.integration.cjs
```

- Chạy lại 17 đơn và 26 lần tính. Kiểm tra giờ duyệt qua đêm, hủy, tính lại và tín dụng theo ngày.
- Sổ giao dịch lưu đơn vị ngày và số phút chính xác cho nhập tay. Tồn tháng 11 là 2,5 giờ. Tháng 12 cộng 1,25, dùng 0,75 và còn 3 giờ. Trên bảng là 2,5 / 1,3 / 0,8 / 3 theo cách làm tròn từng cột của Trial.
- Gửi lại cùng mã thao tác không ghi hai lần. Chặn chỉnh tay tháng đã chốt. Điều chỉnh tháng trước không đổi số đã chốt, hoàn chốt đọc lại phát sinh. Tồn đầu kỳ điều chỉnh theo chênh lệch ngay đầu ngày, giữ lịch sử trước đó. Kiểm tra người ngoài phạm vi, quyền nhập và chốt.
- Kiểm tra ngày 29/02/2028 và 29/02/2032, bỏ năm không nhuận. Lô có ngày trùng không tạo bất kỳ dòng nào. Hai nhân sự cùng phòng, khác vị trí cho kết quả khác nhau trong đơn, lịch nghỉ và bảng tính công.
- Đối chiếu lược đồ sau migration không có khác biệt ở ba bảng LV-41. Prisma còn báo hai khóa ngoại cũ của ContractFormDraft, nằm ngoài phạm vi này.

## Phần còn khác Trial

- Lịch Helios dùng một bản ghi trên mỗi ngày. Dòng lặp yêu cầu năm kết thúc và được sửa riêng. Tối đa 60 dòng, 100 ngày sau khi mở rộng. Không tạo hai quy tắc khác nhau cho cùng ngày. Điều kiện giữa phòng ban, vị trí và chức vụ được kết hợp đồng thời. Để trống tất cả thì áp dụng toàn công ty.
- Tệp .xlsx tối đa 5 MB và 200 dòng mỗi lần. Lịch sử hiển thị 100 lần nhập thành công gần nhất. Chưa kiểm tra trình chọn tệp bằng Chrome, thao tác lưu cài đặt hoặc màn hình điện thoại.
- Chốt thủ công theo người, theo tháng cho quyền quản lý toàn công ty. Khi không đánh dấu dòng, chọn các dòng đủ điều kiện trên trang hiện tại. Chốt giữ số của báo cáo tháng. Các đơn và báo cáo năm vẫn lấy sổ phát sinh. Nút tính toán đọc lại dữ liệu hiện hành.
- Chưa có chốt tự động, chọn cấp quản lý chốt theo cấu hình, nhiều chính sách quy đổi và hết hạn theo nhóm hoặc ứng trước nghỉ bù như phần cài đặt Trial. Bảng hiện dùng một quỹ và số phút/ngày chung, không phát sinh giờ ứng. Không suy diễn công thức ngoài các trường hợp đã kiểm tra.
