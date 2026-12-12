# HR-35 / AT-26 / AT-36 — import hồ sơ có trường tùy chỉnh

## Bằng chứng Trial ngày 12/12/2026

Đã dùng đúng hồ sơ Chrome Dũng (extension `1951bb19-d81b-4cca-b6d4-28eeddff181a`). Người dùng đã cho phép ba tệp QA và xác nhận mở quyền file URL. Đã tải và chạy cả ba tệp; không còn chờ quyền này.

| Luồng | Bằng chứng quan sát | Kết quả mở lại hồ sơ |
|---|---|---|
| Tạo mới | Import 3985, hai dòng `QA_AT26_IMPORT_1212_A/B`, trạng thái TẠO MỚI, thành công 2/2 | Hồ sơ A `13152`: CTV_ test = Mô tả QA bản đầu; Lựa chọn 2 = QA-A |
| Ghi đè trực tiếp | Import 3986, một dòng A, G đổi, H trống; thành công 1/1 | G đổi thành Mô tả QA ghi đè; H **vẫn QA-A**. Báo cáo có H trống không có nghĩa xóa giá trị hồ sơ |
| Import và cảnh báo | Import 3987: bảng Ghi đè, nhãn 2 cột, hai giá trị mới và `Cũ:` gạch ngang, tổng 1 dòng/2 trường | Trước xác nhận vẫn giữ giá trị cũ. Bấm Xác nhận ghi đè → hộp Xác nhận → Đồng ý, sau đó G/H đổi đúng và thành công 1/1 |

Tạo mới không cần chức vụ hoặc vị trí. Tệp mẫu tải bằng nút Tại đây chỉ có sáu tiêu đề A–F: Mã NS, Họ và tên, Phòng ban, Chức vụ, Vị trí, Ngày vào; không có dòng ví dụ hoặc xác thực dữ liệu.

Đã quan sát bố cục form: thanh tiêu đề riêng dưới header, khoảng nền xanh phía trên, form bên trái rộng 550 px, hai ô hàng, danh sách cặp trường/cột, nút thêm và footer CẬP NHẬT/HỦY BỎ. Báo cáo cảnh báo có các cột STT/Ghi đè/các trường đã ánh xạ; sau ghi có thêm Kết quả, thông tin người thực hiện và thời gian.

## Phần đã triển khai

- Kiểu import `employee_mapped` độc lập với kiểu bảy cột `employees` hiện có. Điểm vào ở Import trong danh sách hồ sơ; tài khoản chưa đủ quyền dùng mapped import giữ luồng cũ.
- Trường được lấy theo định nghĩa của tenant, không sao chép ID/tên trường Trial. Ánh xạ cột, giới hạn hàng, hai chế độ; tạo/cập nhật hồ sơ và giá trị tùy chỉnh trong cùng transaction Serializable.
- Ô trống giữ nguyên giá trị đang có. Xem trước phân biệt các giá trị thực sự thay đổi; cảnh báo phải chờ xác nhận. Tổng thay đổi tính trên **toàn bộ file**, kể cả dòng sau giới hạn xem trước 20 dòng.
- Toàn bộ dòng chờ ghi, gồm dữ liệu cũ/mới, được mã hóa AES-GCM và gắn AAD theo job/tài khoản/dòng. API chỉ trả các cột đã ánh xạ sau khi kiểm tra lại quyền; không trả ciphertext hoặc giá trị tùy chỉnh không được chọn.
- Kiểm tra lại tài khoản, quyền nhân sự, quyền nhạy cảm, phạm vi ban đầu/current, định nghĩa trường, phiên bản giá trị và `updatedAt` hồ sơ. Xung đột ở một dòng làm rollback toàn bộ lần ghi. Lịch sử công việc dùng helper chung; audit chỉ ghi ID/mã luồng, không ghi giá trị tùy chỉnh.
- Không tạo tài khoản, hợp đồng hoặc dữ liệu lương khi import. Bảo toàn chức danh tự nhập và liên kết danh mục cũ đã ngừng hoạt động khi chúng không đổi; chặn gán mới vào danh mục đã ngừng. Không có migration cho thay đổi này.

## Kiểm chứng

API thật trên clone `helios_at262736_qa_20261211`, port 4182: tạo hai hồ sơ QA, hai trường tùy chỉnh; tạo/ghi đè ô trống/cảnh báo/mở lại báo cáo đều đạt. Thử sửa dòng B sau xem trước làm lần ghi hai dòng thất bại; A và B không bị cập nhật dở dang. Đã kiểm tra staging không có giá trị QA rõ, audit không có giá trị riêng tư, không tạo account. Báo cáo `/tmp/at262736-mapped-api.log`, fixture `/tmp/at262736-mapped-fixture.json`.

Safari tại localhost:3184 đã đăng nhập lại bằng thông tin QA có sẵn; giữ nguyên ba tab người dùng. Đã chọn tệp qua hộp thoại macOS, chọn chế độ cảnh báo, hàng 2–2, thêm hai ánh xạ G/H từ danh mục thật, gửi form. Job `f222c675-2c90-484f-8e18-4a3f8ddc5f8f`: bảng 1 dòng/2 thay đổi đúng; Escape và Hủy bỏ quay về xem trước; Đồng ý ghi xong, tải lại giữ báo cáo, dữ liệu thật của hai trường đã được kiểm tra lại. Chỉ chạy `validateJob`/`commitJob` cho **đúng job QA này**, không khởi động worker tổng có thể xử lý thư dữ liệu seed.

Trong nghiệm thu Safari đã phát hiện và sửa vị trí menu bị tính hai lần khi dùng floating ở ngoài dialog, chiều cao mode 36→48, thiếu thanh tiêu đề/khoảng nền, màu trường bắt buộc và định dạng ngày ISO→dd/mm/yyyy. Bản cuối Safari đã kiểm tra search trường QA import text, menu có giới hạn chiều cao, Escape đóng menu; popup focus Hủy bỏ và Escape trả focus về Xác nhận ghi đè. Đã tái hiện rồi sửa Import từ báo cáo chỉ đổi URL mà không đổi form; hậu kiểm báo cáo → Import mở form trống, Hủy về danh sách, Import từ toolbar vào đúng form mới đều đạt. Chưa khẳng định thao tác ArrowDown/Enter của danh sách trường tương đương Trial; Safari mặc định Tab bỏ qua một số nút.

Gates: 1.481 unit / 186 suite, 115 E2E / 18 suite, 65 UI policy; API/web typecheck, lint các tệp sửa, build API và webpack web, audit strict không có route ngoài backlog đều đạt ở lần kiểm tra ghi nhận. Không suy từ các gates này rằng toàn bộ ba item đã tương đương Trial.

## Khoảng trống còn lại — không đóng item

Mapped import hiện có bảy trường cơ bản và các trường tùy chỉnh scalar không chọn nhiều: char/text/editor/integer/real/money/date/time/monthyear/month. Trial có 123 lựa chọn, gồm liên kết đối tượng, danh sách nhiều lựa chọn, trường HR khác và các bảng con. **Chưa đủ 123 trường**, chưa có tự tạo danh mục theo hierarchy `||`, chưa nhập các bảng con Thông tin khác; không tự đặt định dạng Excel cho các loại chưa được đo trên Trial. Bộ chọn các loại chưa hỗ trợ không đưa ra tùy chọn giả.

New profile cần phòng ban và ngày vào vì schema hiện có; Trial chỉ đánh dấu Mã NS/Họ tên bắt buộc. Cần kiểm chứng hành vi Trial khi thiếu hai giá trị này trước khi thay quy tắc/schema. Giao diện Hủy trên trang xem trước hiện quay về danh sách; chưa có thao tác hủy job phía server tương đương Trial. Báo cáo chỉ hiển thị 20 dòng đầu, chưa có phân trang toàn bộ báo cáo.

AT-26/27/36 vẫn partial; còn năm nguồn bộ lọc hệ thống, nguồn dương HAS_PENALTY và các nhóm keyword chưa nối đủ. **Chưa push hoặc production. Kiểm tra cuối trên DB thật còn xác nhận mẫu tải có đúng 1 dòng/6 tiêu đề, từ chối mode sai kiểu và giữ chức danh tự nhập khi import; chức danh QA đã khôi phục sau thử.**
