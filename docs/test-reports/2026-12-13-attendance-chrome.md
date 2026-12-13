# 13/12/2026 · Đối chiếu Chrome cho AT-36, AT-26 và AT-27

Chrome HELIOSOFFICIAL, độ rộng 1.920 px, Trial và Helios QA 3184. Chỉ thao tác với mẫu và hồ sơ thử. Đã trả kiểu xem trên Trial về Mặc định và kiểm tra sau khi tải lại. Không thay đổi bảng công hay duyệt đơn trên production.

## AT-36 và AT-57

- Di chuột Chấm công và mở Bảng chấm công. Trial có menu tab ≡, cài đặt cột, kiểu xem, số bản ghi, trang, Export và Cài đặt. Hàng tiêu đề cao 45 px, hàng nội dung 54 px. Cột thời gian áp dụng 329 px, ngày tạo 169 px. Helios trước sửa đo được 366 và 134 px.
- Chia đôi, mở mẫu Trial 552. Khung bên phải bắt đầu ở 878 px, rộng 1.042 px. Helios QA đo 878,125 và 1.041,875 px. Phím mũi tên phải trên vạch phân chia đổi chiều rộng khung còn 1.004,875 px. Mở Công thức chấm công của mẫu QA 85563b67, kiểm tra 10 cột, công chuẩn, từ khóa và Escape. Trượt qua rộng 960 px trên cả hai hệ thống. Đã phát hiện thanh tiêu đề che nút đóng ở bản thử đầu.
- Tùy chỉnh tabs. Trial có hộp thoại 500 × 270 px, thêm mới rộng 582 px. Menu mặc định có Tất cả, tab gồm Hoạt động, Không hoạt động, Tất cả. Ba điều kiện gồm Loại đối tượng, Tên bảng chấm công và Hoạt động. Trong nhóm dùng AND, giữa các nhóm dùng OR. Khi bỏ trống tab nguồn, Helios dùng Tất cả. Đây là cách xử lý phía Helios, chưa kiểm chứng bằng thao tác ghi trên Trial.
- Trên Helios tạo tab riêng QA AT36 1312 với loại Danh sách và tên chứa physical calendar hours. Từ 49 kết quả còn đúng một mẫu, tải lại giữ kết quả. Quyền xem, tìm kiếm, lọc, sắp xếp, phân trang và xuất dùng chung điều kiện API. Bộ lọc không thay thế điều kiện cấp quyền. Tách bộ tham số của danh sách chính và danh sách nhân sự trong khung.

## AT-27 và đơn làm thêm

- Mở đơn QA 6d2f1014 ở bước duyệt cuối. Bảng 9 cột. Popup 584 px. Đổi dòng 18–20 giờ sang Nghỉ bù, dòng 20–22 giờ vẫn Tính công. Escape giữ trạng thái Đang duyệt. Đơn 2aca5572 ở bước đầu không có bộ chọn ghi nhận. Không phê duyệt thử trên hai đơn này.
- Tạo mới. Lý do → Tạo nhanh rộng 620 px, giới hạn, phạm vi và thêm cặp Nghỉ từ, Nghỉ đến. Escape bỏ bản nháp. Chọn GPS dòng một, thêm dòng hai, thay đổi Chốt riêng thành Có trong khi dòng một giữ Không. Danh sách Wifi của QA rỗng. Chính sách đã khôi phục chỉ cho chọn Tính công lúc tạo. Kết quả tính thật và thao tác khôi phục có trong báo cáo ngày 12/12.

## AT-26 và HR-35

- Mở trang Import hồ sơ. Trial có danh sách cột 120 giá trị, mục Lựa chọn nâng cao mở sẵn. Bộ chọn mặc định rỗng, ba danh mục theo thứ tự Phòng ban, Vị trí, Chức vụ. Đã chọn cùng lúc Phòng ban và Chức vụ rồi bỏ trên Trial. Không tải thêm tệp lên Trial.
- Phòng ban dùng ||. Helios chỉ cho tự tạo khi cả quyền quản lý nhân sự và quyền quản lý hồ sơ nhạy cảm có phạm vi toàn công ty. Cấp mã DEP, POS, TTL theo quy ước Helios. Không suy đoán quy tắc cấp mã nội bộ của Trial. Kế hoạch nằm trong dữ liệu mã hóa, không tạo danh mục ở bước xem trước. Tên trùng trong cùng cấp phải dùng mã. Kiểm tra lại danh mục và quyền trước ghi.
- Kiểm tra API thật trên DB QA, job db37deba-e0a3-4a1b-b4a6-9c48808f50d3. Hai hồ sơ dùng chung cây hai cấp, một vị trí và một chức vụ, 4 sự kiện tạo danh mục. Nhập lại 0 thay đổi, cảnh báo 6 trường khi đổi cả ba trường của hai người. Sửa đồng thời người thứ hai làm hủy toàn bộ giao dịch, không để lại phòng ban, vị trí hay chức vụ của lần ghi lỗi.
- Trial còn mục Thông tin khác với 8 bảng con. Đã mở Bằng cấp và thấy Từ tháng, Đến tháng, Trình độ học vấn, Nơi đào tạo, Chuyên ngành, Hình thức. Chưa triển khai nhập bảng con. Chưa xác minh quy tắc ghép nhiều dòng vào người trùng mã, không coi đó là dữ liệu có thể ghi đè an toàn.

## Hậu kiểm bản cuối

- Đã sửa lớp phủ khung trượt cao hơn thanh tài khoản. Bấm chuột nút Đóng khung chi tiết trả về tab có một dòng. Hộp thoại thêm tab rộng 582 px, Menu mặc định → Tất cả mở ba lựa chọn trạng thái. Đã thử Hoặc, Hủy, Escape. Chia đôi ẩn Vị trí ở bảng con vẫn giữ kết quả bảng chính, khôi phục hiển thị đủ. Mặc định mở trang riêng, Công thức chấm công đủ 10 cột, có Công chuẩn.
- Danh sách đủ 49 mẫu trên QA, tọa độ đầu bảng 173 px, chiều cao 45/54 px và cột Thời gian áp dụng 329 px giống Trial. Cột Ngày tạo trên QA rộng 166 px, Trial 169 px. Tên mẫu và chu kỳ lệch 1 px. Bảng phân ca sau cuộn ngang 850 px, ranh giới Mã NV, Họ và tên và Phòng ban lần lượt là 135–267, 267–447, 447–725 px ở cả tiêu đề và dòng đầu.
- Hai nhân sự QA-CALENDAR có 24/26 ngày tính đến 13/12. Chạy lại qua AttendanceCalculationService cho đúng hai mã, thêm 2 dòng. Lặp lại thay đổi 0 dòng. Chrome xác nhận 100%, 12 cột, ca 22–06 có TOTAL 8, TODAY 1.999722 và ca có nghỉ TOTAL 10, TODAY 3.999722. Các cột còn lại 0 theo cấu hình không tách. Chưa kiểm chứng toàn bộ tổ hợp công tác, chốt nhiều cặp và phân bổ liên kỳ trên Trial.
- Bộ chọn danh mục Import đã chuyển sang danh sách có tìm kiếm và nhấn chọn nhiều, hướng dẫn phân cấp nằm trong dấu hỏi. Kiểm tra lại trên Chrome, cả hai lựa chọn cùng được đánh dấu, bộ chọn GPS của đơn vẫn dùng checkbox.
- 1.572 kiểm thử đơn vị, 115 tích hợp, 65 quy tắc UI đạt. Typecheck API và web, build API và webpack đạt. Lint toàn dự án 0 lỗi, 84 cảnh báo.

## Kiểm chứng sau khi lưu 2d009d5

- Kiểm tra lại ba chế độ trên API và DB QA riêng với mẫu 85563b67. Ca 22–06 trả TOTAL lần lượt 8, 2, 8. Hai cột OVER_NIGHT theo ca và ngày trả 0, 6, 6. Khi tính đủ ca, TODAY_NIGHT 2 và NEXT_NIGHT 6. Đã kiểm tra ca có giờ nghỉ, hai ca đêm liên tiếp, giữ số liệu khi chốt kỳ, tính lại sau mở chốt, thiếu nguồn lịch sử và khôi phục cấu hình. Đã dọn chốt và phân ca tạm của lần kiểm tra.
- QA có 138 migration đã áp dụng. So với origin/main 44644e3, nhánh có 16 migration mới. GitNexus trước khi lưu báo CRITICAL, 78 tệp và 238 luồng trong phần thay đổi đã chọn, 384 tệp và 672 luồng khi so sánh toàn nhánh. Audit chức năng strict không có lỗi, không thiếu guard hay route chưa khai báo.
- Lệnh pii:protect-attendance-filters --dry-run yêu cầu cấu hình khóa riêng. QA dùng khóa phát triển của ứng dụng nên không chạy lệnh này. Đã gọi dịch vụ protectAttendanceFilterStorage ở chế độ chỉ đọc trên bản QA, kiểm tra 789 bản ghi, 0 cần thay đổi, 0 xung đột. Chưa kiểm tra khóa hoặc dữ liệu production.
