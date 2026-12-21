# CT-01, CT-02, CT-16, CT-19 · Kiểm tra ngày 21/12/2026

## Chrome HELIOSOFFICIAL trên 1Office Trial

- Từ chi tiết hợp đồng, mở Sắp xếp bố cục, Widget, Widget thống kê, thả vào cột, mở bánh răng. Menu có Cài đặt, Di chuyển, Nhân bản và Xoá. Ngăn bên phải rộng 430 px có ba thẻ Dữ Liệu, Giao Diện, Nguồn Dữ Liệu. Hợp đồng nhân sự mới dùng ngày ký trong tháng, hiển thị 3 trước và sau thử. Đã gỡ các widget tạm.
- Thử điều kiện Mã HĐ, đọc danh sách toán tử văn bản và ngày, chọn Phòng ban ở Bộ lọc menu, xem các phép đếm, đếm duy nhất, tổng, lớn nhất, bé nhất và trung bình. Trial cho chọn Nhân sự, Người ký, Hợp đồng cha và Số lượng file đính kèm trong trường tính toán. Không lưu thay đổi vào widget có sẵn.
- Hai thẻ bảo hiểm đều hiện 0, không có nguồn hoặc cách tính điền sẵn. Tại Hồ sơ BH, cả Báo tăng và Báo giảm đều bị chặn vì đơn vị AITS chưa đăng ký 1-IVAN. Không gửi hồ sơ bảo hiểm hoặc đăng ký dịch vụ. Không suy ra biến động từ ký hợp đồng, lương hay ngày vào làm.
- Cờ duyệt tắt thì không mở được đối tượng hợp đồng hoặc lưu nháp luồng. Bật cờ theo phép của chủ dự án. Tạo bản nháp QACT1521 số 248 với đúng hai bước, cùng tài khoản đăng nhập. Trial chặn nối đồng thời một bước tới bước duyệt khác và nút từ chối. Khi áp dụng phiên bản 1.0 đã chọn Không áp dụng cho 869 bản ghi chờ.
- Trial chặn hai quy trình cùng chạy. Tạm dừng 199, chạy 248 cho duy nhất hợp đồng thử 7321 của QA_AT26_IMPORT_1212_B, không ký và không lương. Tạm dừng 248, khôi phục 199 ngay sau khi tạo. Danh sách xác nhận 199 Hoạt động và 248 Tạm dừng. Hồ sơ đang chạy tiếp tục qua cả hai bước. Bước đầu Chờ duyệt, Chờ hiệu lực. Duyệt có ý kiến rồi tới bước hai Đang duyệt, Chờ hiệu lực. Kết thúc Đã duyệt, Đang hiệu lực, hai ý kiến hiện mới nhất trước. Không mở khóa QA 13155.
- Đã tắt duyệt, tải lại xác nhận bốn cờ tắt, tắt, bật, bật. Bộ đếm tự tăng từ 269 lên 270 do tạo một hợp đồng. Đã xóa riêng 7321, Trial xác nhận xóa một bản ghi. Lệnh xóa quy trình 248 bị khóa sau khi đã chạy nên giữ tạm dừng cùng lịch sử.

## Helios QA tách biệt

- Chrome quản trị, mở chi tiết QA_RENEW, thêm các widget, kiểm tra nguồn do tôi tạo, đổi tháng, nhân bản, thêm nhóm Hoặc, thay nhãn, lưu và tải lại. Đếm được 1 hợp đồng ký, 0 tăng tháng sau và 2 tăng ở hai kỳ qua nhóm Hoặc. Chọn Di chuyển sang cột 2 và hủy bố cục. Lọc nhanh Mã HĐ và Phòng ban cho kết quả 1 với QA_TWO_LEVEL và 0 với QA_RENEW chưa ký. Tài khoản qa.denied vào thẳng danh sách và URL chi tiết đều bị từ chối.
- Sổ nội bộ cho người có quyền quản lý nhân sự trong phạm vi xem hợp đồng. Tăng 30/11 và 18/12, giảm 19/12. Mỗi loại trong tháng 12 có một bản ghi, lọc tháng 11 có một. Trình duyệt trả thông báo trùng khi thêm lần nữa ngày 18/12. Thử thêm, xóa bản ghi ngày 17/12 và kiểm tra hai sự kiện audit trong giao dịch. Kiểm tra quyền giao giữa hai phạm vi bằng kiểm thử tự động.
- Dữ liệu PostgreSQL thử và dịch vụ Nest thật, hai người duyệt khác nhau, người ngoài luồng bị chặn. Tạo hợp đồng và lương chỉ sau bước hai. Sửa thành 42 giờ sau hai bước, từ chối 44 giờ giữ nguyên 42. Gia hạn chỉ thay thế sau bước cuối. Hiển thị người duyệt, tên bước và trạng thái theo vòng duyệt trong danh sách chờ.
- Chạy build API và web, 2.447 kiểm thử API, 154 đầu cuối, 236 kiểm thử thư viện web. Không ghi dữ liệu QA lên production.

## Giới hạn đã biết

- Sổ CT-19 do HR nhập nội bộ từ ngăn cài đặt widget, mặc định lọc ngày hiệu lực trong tháng. Đây là quyết định triển khai của Helios vì Trial chưa có nguồn đã đăng ký. Không đối chứng được bản ghi IVAN có số dương.
- Chỉ cho phép lọc các trường đã có nguồn và quyền trên Helios. Không trả số lương, nội dung file hay định danh gốc qua thống kê. Không tính file sinh có lương trong số tệp. Trường riêng Trial như ký số và một số trường nghiệp vụ chưa có nguồn tương ứng. Không cộng mã định danh. Đếm duy nhất theo nhân sự, người ký, hợp đồng cha hoặc số tệp. Có thêm tính toán số cho giờ làm việc và tỷ giá. Bộ lọc nhanh theo trường đặt trên widget. Tùy chọn bố cục, màu, hiển thị số và viền lưu theo tài khoản trong trình duyệt. Chưa đối chiếu mọi phối hợp và độ phân giải.
- Helios dùng trang yêu cầu duyệt chung, lưu đề xuất trước khi tạo hợp đồng chính thức. Không thay đổi quy tắc hoàn duyệt hợp đồng đã áp dụng. Trial dùng cùng một người ở cả hai bước. Hai người khác nhau và trường hợp thiếu quyền đã được kiểm tra trên Helios QA. Không thay đổi cài đặt duyệt production.
