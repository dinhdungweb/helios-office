# Phase 5 — Luồng tính lương

Ngày 08/12/2026. Người dùng yêu cầu đưa bản local đã kiểm thử lên web, sau đó hoàn thiện luồng tính lương theo Trial trực tiếp. Thực hiện trên nền main, không gộp working tree cũ. AT-16/18 đã push fdb9c11, VPS160 DEPLOY_OK17:47:36+07, Safari production đã xác nhận chỉ đọc.

## Phạm vi đợt này

- PY-06/08: nguồn công đã chốt + hồ sơ lương hiệu lực, công chuẩn, sản lượng; tính mới và tính lại từ nguồn, giữ cột nhập và công thức sửa tay. Kỳ thủ công giữ cách tính từ đầu vào đã lưu.
- PY-08: chạy nền theo kỳ, chống chạy trùng, tiến độ và lỗi theo nhân sự; kiểm tra quyền hiện tại khi worker thực thi, không ghi token hoặc số tiền vào queue/audit. Lỗi một người giữ kết quả cũ; chưa đạt toàn bộ thì không chốt.
- PY-10/15: nghiệm thu tạo kỳ → tính → chốt → duyệt → công bố → nhân viên đọc đúng phiếu, dùng dữ liệu QA trên local.
- UI: đã xem Trial trực tiếp 08/12: danh sách nhóm tháng/chín cột, menu Tính lại và xác nhận “Bạn có chắc thực hiện tác vụ này?”/ĐỒNG Ý/HỦY BỎ; bảng chi tiết ba hàng tiêu đề, nguồn nhân sự trong thông tin chung và form sửa. Chỉ đọc Trial, không submit.

## Điều kiện nghiệm thu

- Bảng công thiếu/chưa chốt: báo lỗi, không tính thành 0; đổi lương trong kỳ tách đúng giai đoạn; tính lại không trùng.
- Nhân sự chờ tính có kết quả mới; kết quả cũ không bị xóa khi lỗi; thay đổi dòng đang tính gây xung đột thay vì ghi đè.
- Có quyền, scope và 2FA ở API; worker kiểm tra lại người yêu cầu và scope. Tiền/đầu vào vẫn mã hóa.
- Safari local kiểm tra cùng các điểm vào; hồi quy API và giao diện, audit strict/typecheck/build trước push/deploy.
- Không dùng bảng giả lập để tuyên bố nghiệm thu chi trả thật. Thuế/bảo hiểm pháp định, đối soát kế toán và các phần PY khác giữ trạng thái backlog riêng.

## 09/12 — Admin tự cấu hình mẫu (PY-06, PY-03/08)

- Xem Trial Admin trực tiếp `/apps/wage-template/add`: thông tin chung bên trái550px, nguồn công/thủ công ẩn hiện phòng ban-vị trí, người quản lý/theo dõi, hình thức lương và phiếu; hàng cột cuộn ngang, kiểu số/chữ, sáu lựa chọn tổng hợp gồm trung bình/công thức; CẬP NHẬT/HỦY BỎ cố định. Chỉ đổi lựa chọn trong form mới để xem rồi HỦY, không submit Trial.
- Lưu mặc định vào phiên bản mẫu bất biến, validate scope/catalog/nhân sự, tạo kỳ kế thừa, không sửa kỳ cũ. Kỳ thủ công không tự thêm cả công ty; nguồn công bắt buộc đã chốt. Từ khóa THUC_LINH/TONG_THUNHAP là đầu ra được chỉ định bằng mã, không suy đoán tiêu đề.
- Admin tự chọn công chuẩn từ nguồn chấm công hoặc cột hằng số, tự đặt hệ số OT/phụ cấp/công thức, không đợi người phát triển cung cấp chính sách công ty. Không đặt26 hay tỷ lệ pháp định cứng.
- Nghiệm thu Safari QA DB riêng/Redis DB5 để không tranh job root. Kiểm tra lưu→đọc lại→sửa tạo phiên bản→tạo kỳ kế thừa→tính cả kỳ trực tiếp→chốt/duyệt/công bố/phiếu; kiểm tra không đổi snapshot kỳ cũ và quyền ngoài phạm vi.
- Cấu hình lịch tự tạo, người được xem, liên kết báo cáo tổng hợp và nguồn thuế/BHXH/điều chỉnh/tạm ứng là các phần còn phải nối riêng; không hiển thị lựa chọn giả chỉ lưu mà không có tác dụng. Chưa đóng PY-06/Phase5 cho đến đủ DoD.

## 09/12 — Hoàn thiện sau đối chiếu trực tiếp

Người dùng yêu cầu đối chiếu web mẫu và làm nốt, bao gồm các phần còn thiếu đã báo. Nhánh feat/PY-06-template-parity-completion nền235b6ef; không gộp root dirty.

- PY06: đã xem lại Trial mới /apps/wage-template/add: đối tượng xem hỗn hợp Nhân sự/Phòng ban/Vị trí/Chức vụ/Quyền; phạm vi tất cả/công ty/chi nhánh/phòng ban. Lịch tự tạo có Không tạo/Ngày cuối tháng/ngày1–31 của tháng trước hoặc tháng hiện tại. Cột Lương tổng hợp Ẩn/Hiện; Giá trị tổng hợp Tổng/Min/Max/Trung bình. Chỉ mở menu, không lưu Trial.
- Đã bổ sung code: cấu hình lịch versioned và worker tạo kỳ qua service thường, kiểm tra quyền hiện hành/nguồn công và unique; chọn cột/kiểu tổng hợp thực, liên kết tổng hợp và giữ cấu hình khi sửa kỳ; quy tắc xem lọc dòng và tổng API trong quyền phân hệ hiện có. Đang kiểm thử.
- Đã mở Trial Thuế TNCN: báo cáo Chi tiết, lọc Năm/Quý/Tháng, công ty/từ khóa, Export/Biểu mẫu; tháng12 không có dữ liệu. Cài đặt lương5mục không có trang BHXH/PIT riêng. Cần xem mẫu công thức đang dùng trước khi triển khai PY11/12, tiếp theo PY13/14 và nghiệp thu browser/deploy.
