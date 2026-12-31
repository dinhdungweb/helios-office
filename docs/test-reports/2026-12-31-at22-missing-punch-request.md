# AT-22 · Bổ sung chốt Vào hoặc Ra sau khi hết ca

Ngày 31/12/2026, mở [bảng 553 tháng 12 trên 1Office Trial](https://trial.1office.vn/apps/timekeep-attendance-attendance?view_id=553&month=12&year=2026) bằng Chrome HELIOSOFFICIAL. Chỉ dùng QA_AT27_CTRL_1212 và lịch 1106. Ca JGA từ 08h đến 17h, nghỉ 12h đến 13h, chuẩn 480 phút. Lấy tệp từng người ở mỗi mốc sau khi bảng tính xong. Đối chiếu thêm Tổng hợp, Chốt vân tay, Phạt và lịch sử duyệt.

## Từ chốt gốc tới đơn đã duyệt

| Ngày | Chốt duy nhất ban đầu | Đơn bổ sung | Chờ duyệt | Đã duyệt đủ hai bước | Hoàn duyệt |
|---|---|---|---|---|---|
| 21/12 | Ra 16:49 | 326, Vào 08:09 | 0 công | 460 phút, 0,9583 công | 0 công |
| 22/12 | Vào 08:09 | 327, Ra 16:49 | 0 công | 460 phút, 0,9583 công | 0 công |

- Chọn lý do “Quên chốt vân tay” trên Trial thì trường “Phạt tiền” hiện “Không”. Trước khi gửi và khi cả hai đơn chờ, mỗi ca thiếu đúng một chiều. Chưa ghi nhận lần quên, phút đi muộn, phút về sớm hay phạt tiền.
- Khi 326 đã duyệt và 327 còn một bước, chỉ ngày 21 có công. Sau khi duyệt cả hai, từng ngày có 08:09–16:49, trừ nghỉ 60 phút còn 460 phút, muộn 9 phút, về sớm 11 phút. Mỗi ngày có 1 lần quên chốt, 0 ₫ phạt trên mẫu 553. Tab Chốt vân tay phân biệt chốt phần mềm với chốt từ đơn.
- Mẫu 553 cộng số từng ngày đã làm tròn 4 chữ số. Hai ngày cho 15,3334 giờ, 1,9166 công, 18 phút đi muộn, 22 phút về sớm, 2 lần quên chốt, 0 ₫ phạt. HOFF giữ độ chính xác của công thức nội bộ và tính tổng mặc định trong Excel từ số đã xuất.
- Sau khi hoàn duyệt đủ hai bước cả 326 và 327, dữ liệu mọi ô của SHIFTS, DATES, MONTH và CHECKINOUTS giống hệt tệp trước khi nộp. Sau khi hoàn duyệt lịch 1106, bảng tính xong và 95/95 ô trên hàng QA khớp trước khi thử. Hoàn duyệt để lại bản ghi chờ. Xóa vĩnh viễn là thao tác riêng cần xác nhận.

## Kết quả trên HOFF

Trước sửa, HOFF đã ghép được hai cặp 08:09–16:49 nhưng tổng số lần quên bằng 0. Với đơn chỉ có Vào 14:48 và không có chốt khác, HOFF suy đoán nhầm thành Ra. Bản sửa giữ chiều đã duyệt, ưu tiên chốt gốc có chiều nếu trùng giờ. Giờ từ đơn làm thêm và chốt tự động giữ quy tắc riêng.

- `SHIFTS!NO_CHECKINOUT` phản ánh thiếu giờ. `SHIFTS!NO_CHECKINOUT_NUMBER` đếm chốt bổ sung được duyệt có mã `NO_FINGER`. Tổng ngày và tháng lấy số lần từ các ca. Công thức do doanh nghiệp khai báo được ưu tiên. Máy hỏng, công tác và lý do khác không tự tăng số lần quên.
- Lấy mã lý do từ đơn đã duyệt theo đúng nhân sự và ngày làm việc. Không cần tải log máy khi chỉ tính số lần. Không đưa mô tả tự do vào bảng công. Chốt Ra qua đêm nằm trong nhật ký ngày hôm sau, số lần và tiền phạt thuộc ca gốc. Chỉ ca liên quan nhận lý do khi có nhiều ca.
- CHECKINOUTS trong Excel xếp theo thời gian. Chốt từ đơn giữ mã APP cho công thức và có định dạng hiển thị “Đơn từ”. Đối chiếu nhật ký theo ngày, giờ tới phút và mã lý do. Tên nguồn chốt gốc phụ thuộc cách tạo dữ liệu.
- Trên mẫu 553, cột phạt quên chốt là công thức `=0`. Mẫu đang hoạt động trên HOFF dùng `=IF(CHECKINOUT_REASON="NO_FINGER",50000,0)` và công thức đi muộn riêng. Chạy dữ liệu giả với chức danh Nhân viên Fulltime qua bộ tính production ở chế độ chỉ đọc cho 0,98 công mỗi ngày và 68.000 ₫ phạt gồm 50.000 ₫ quên chốt, 18.000 ₫ đi muộn. Hai ngày tương ứng 1,96 công và 136.000 ₫. Đây là phép thử công thức, không khấu trừ của nhân viên. Không sửa cấu hình, kỳ khóa hoặc dữ liệu công production.

## Kiểm thử

- PostgreSQL trống, chạy migration, gửi hai đơn, duyệt lần lượt, tính lại và hủy lần lượt. Số lần theo chuỗi 0 → 1 → 2 → 1 → 0. Kiểm tra chốt gốc, ca, ngày, tháng, tiền phạt mặc định và theo công thức riêng, đọc lại tệp Excel. Dọn database tạm sau thử.
- So tệp Trial với ba tệp HOFF ở các mốc chờ duyệt, duyệt một và duyệt hai. Mỗi mốc so 16 trường ca và 14 trường ngày cho hai ngày, thêm 10 ô tháng. Khớp 210/210 ô trước và sau khi tính lại bản sao HOFF bằng LibreOffice Calc. Các trường gồm ngày, chốt, phút làm, số giờ, số công, muộn, sớm, thiếu giờ, số lần, lý do và tiền phạt. Không dùng Microsoft Excel cho lần kiểm tra này.
- API qua 327 bộ, 3.166 kiểm thử. Kiểm tra kiểu, build, ESLint và kiểm tra tính năng nghiêm ngặt. Không cần migration mới.
