# AT-18 · Xuất file tính công từng nhân sự · 15/12/2026

## Đối chiếu trên Chrome

- Trên 1Office Trial, bấm chuột phải vào mã nhân viên và ô ngày. Menu rộng 240 px, cao 138 px, ba nút cao 38 px. Thứ tự là “Tính toán lại công, phạt”, “Xuất file tính công”, “Cập nhật chốt vân tay”. Nút giữa tải XLSX trực tiếp. Đã tải file Trial và đối chiếu với file mẫu người dùng cung cấp.
- File mẫu có 8 sheet, 574 tên theo sheet, 3.154 ô công thức. Các cột tùy chỉnh, loại nghỉ, thành phần lương và địa điểm thay đổi theo cấu hình. Không chép dữ liệu cá nhân hoặc công thức phạt riêng của đơn vị vào mã nguồn.
- Helios QA chạy trên localhost trong cùng hồ sơ Chrome HELIOSOFFICIAL. Dùng hai nhân sự giả lập, cơ sở dữ liệu cách ly, bộ đọc bảng và trình xuất thật. Phiên và vai trò quản trị được giả lập. Có kiểm thử HTTP riêng cho phân quyền. Đã thử menu, kích thước, tiêu đề nút xuất, Escape, Shift+F10, tải trực tiếp trên bảng mặc định và bảng theo mẫu. Nút cập nhật chốt cần ô ngày có dữ liệu. Không ghi thay đổi chấm công.
- Kiểm tra cả ba lượt tải bằng cách mở lại file và đối chiếu nhân sự. QA_018 có 24 giờ, QA_019 có 15 giờ, cột tùy chỉnh tương ứng 3 và 0.

## Dữ liệu và công thức

- Theo thứ tự MONTH, DATES, SHIFTS, SHIFTMORES, OVERTIMES, MEETINGS, MISSIONS, CHECKINOUTS. Mở ở SHIFTS như mẫu. Các bảng nguồn không phát sinh giữ hàng tiêu đề và vùng tên trống. Mỗi lần xuất chỉ lấy một nhân sự trong phạm vi đọc, đúng kỳ và dòng tách của mẫu khi có.
- Tệp mẫu Helios QA_018 có 2.374 ô công thức và 541 tên theo sheet. Công thức cùng dòng dùng địa chỉ ô để tránh Excel tự diễn giải cả cột. Liên kết giữa các sheet dùng vùng tên. Giá trị nhập dạng chuỗi vẫn là văn bản, công thức được kiểm tra bằng bộ phân tích của chấm công.
- Trên bản sao, xóa kết quả lưu sẵn rồi dùng LibreOffice tính lại. Đổi giờ ca đầu từ 8 thành 4 làm tổng tháng giảm từ 24 xuống 20 và tổng số ca đủ 6 giờ giảm từ 3 xuống 2 qua IF, SUMIFS và SUM. Không có lỗi công thức. Chưa thử ứng dụng Microsoft Excel. Dữ liệu ca giả lập thiếu một số đầu vào nên có 31 ô công thức ngày cần tính khi mở file.
- API từ chối đối tượng ngoài phạm vi, tham số sai và yêu cầu thiếu quyền. Kỳ mẫu đã chốt trả 409 khi thiếu nhân sự trong danh sách đã chốt, thiếu ảnh chụp hoặc phát hiện sai khác công thức hay kết quả đã lưu. Ảnh chụp lịch sử không lưu mọi đầu vào thô. Chỉ ghi nhật ký sau khi tạo file thành công, không ghi số lương vào nhật ký. Không thay đổi cấu trúc cơ sở dữ liệu.

## Hậu kiểm bản 88d83c0 và sửa tương thích mã cũ

- Production ghi nhận lỗi 502 lúc 15h13, sau đó ba lần liên tiếp web bản mới và các dịch vụ hoạt động. Web và API trả 401 cho yêu cầu chưa xác thực. Đăng nhập Chrome HELIOSOFFICIAL, mở bảng tháng 12. Menu từ mã và ô ngày đúng kích thước và thứ tự Trial. Tải file từ ô ngày 04/12 và từ mã QA-CC-23, QA-APPROVER-0512. Cả ba file đúng nhân sự và đủ 8 sheet. Hai lượt QA-CC-23 có 2.550 công thức, QA-APPROVER-0512 có 2.552.
- Cảnh báo xuất lỗi đã xuất hiện trước lần thử đầu tiên. Tái hiện riêng ở HL-003 do dữ liệu mẫu dùng emp-003. Điều chỉnh kiểm tra mã trên API xuất để chấp nhận UUID và mã cũ dạng emp- kèm ba chữ số. Giữ nguyên kiểm tra phạm vi. Thử HTTP với cơ sở dữ liệu cách ly, cả UUID và emp-003 trả 200, hồ sơ không có trả 404, ký tự đại diện trả 400. Kiểm thử lặp tham số và thiếu quyền đều đạt.
- 1.804 kiểm thử đơn vị, 119 kiểm thử HTTP và 90 kiểm thử giao diện theo quy tắc đạt. Build API và kiểm tra kiểu dữ liệu đạt. ESLint không có lỗi, 84 cảnh báo.

## Hậu kiểm bản 18aafa0

Lúc 15h38 ghi nhận một phản hồi 502 khi chuyển bản, sau đó ba lượt kiểm tra liên tiếp đạt. Trên cùng tab Chrome HELIOSOFFICIAL, bấm chuột phải vào HL-003 và chọn Xuất file tính công. Chrome đã tải file và không còn báo lỗi. Giá trị MONTH!B2 đúng mã HL-003, đủ 8 sheet, 2.544 ô công thức. Xóa kết quả lưu sẵn trên các bản sao của ba hồ sơ mẫu production rồi tính lại bằng LibreOffice, không có lỗi công thức. Tổng giờ là 0 ở cả ba file. Trường hợp có giờ công dương và sửa đầu vào đã thử bằng dữ liệu cách ly.
