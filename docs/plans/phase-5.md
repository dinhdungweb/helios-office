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
