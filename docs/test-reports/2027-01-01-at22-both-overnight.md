# AT-22 · Quên cả chốt Vào và Ra của một ca đêm

Ngày 01/01/2027, đối chiếu [bảng 553 tháng 12/2026](https://trial.1office.vn/apps/timekeep-attendance-attendance?view_id=553&month=12&year=2026) của 1Office Trial với HOFF. Dữ liệu thử của QA_AT27_CTRL_1212 gồm lịch 1110 và một đơn 333. Không tạo chốt máy. Không sửa quy trình hay cấu hình phạt. HOFF dùng PostgreSQL tách biệt với hai mẫu tính công, không ghi nhận công hay tiền phạt cho người thật.

## Dữ liệu thử và kết quả

Ca C (CA_C) bắt đầu lúc 22:00 ngày 21/12/2026 và kết thúc lúc 06:00 ngày 22/12, giờ Việt Nam. Đơn có hai dòng, Vào lúc 22:09 ngày 21/12 và Ra lúc 05:49 ngày 22/12. Cả hai cùng dùng lý do Quên chốt vân tay (NO_FINGER), cột Phạt tiền ghi Không.

| Mốc | Phút làm | Muộn / sớm (phút) | Lượt quên chốt đã duyệt | Công Trial và HOFF mặc định | Phạt mặc định | Công theo mẫu công ty | Phạt theo mẫu công ty |
|---|---:|---:|---:|---:|---:|---:|---:|
| Có lịch, chưa gửi đơn | 0 | 0 / 0 | 0 | 0 | 0 ₫ | 0 | 200.000 ₫ |
| Đơn chờ duyệt | 0 | 0 / 0 | 0 | 0 | 0 ₫ | 0 | 200.000 ₫ |
| Duyệt bước đầu | 0 | 0 / 0 | 0 | 0 | 0 ₫ | 0 | 200.000 ₫ |
| Duyệt bước cuối | 460 | 9 / 11 | 2 | 0,9583 | 0 ₫ | 0,98 | 68.000 ₫ |
| Tính lại | 460 | 9 / 11 | 2 | 0,9583 | 0 ₫ | 0,98 | 68.000 ₫ |
| Hoàn duyệt đơn, giữ lịch | 0 | 0 / 0 | 0 | 0 | 0 ₫ | 0 | 200.000 ₫ |

- Khi duyệt đủ, bảng 553 hiện 0,9583 IO ngày 21 và 0 IO ngày 22. Cả 460 phút (7 giờ 40 phút, hiển thị 7,6667 giờ) và hai lượt quên chốt thuộc ca ngày 21. Ngày 22 chỉ có dấu IO, không cộng công, muộn, sớm hay tiền phạt. Mục Phạt trên Trial ghi “Không bị phạt”.
- Mẫu công ty được chạy riêng với bản sao 14 công thức và hồ sơ giả lập Nhân viên Fulltime không có lần đi muộn nào khác. Trước duyệt, phạt 1 ngày nghỉ không lý do. Sau duyệt, công thức ghi 7,8 giờ tính công, bỏ phạt nghỉ và tính 50.000 ₫ một lần cho ca có lý do NO_FINGER, cộng 9 × 2.000 ₫ đi muộn. Về sớm 11 phút không phát sinh tiền phạt theo công thức này. Các số tiền là kết quả mô phỏng.

## Chênh lệch đã sửa

- Trước duyệt, Trial ghi 1 ngày nghỉ không lý do, 0 giờ vắng mặt không lương. HOFF từng tự lấy 8 giờ theo lịch cho OFF_TIME tại SHIFTS và DATES. Nay chỉ tính số phút vắng không lương đã xác định từ đơn. Kiểm tra thêm ca ngày và khoảng vắng 60, 150 phút. Giữ LEAVE_NOREASON, thời lượng theo lịch, các cờ thiếu chốt và cách tính phạt.
- Biểu mẫu tạo và sửa đơn HOFF từng hiển thị cả hai dòng cùng ngày 21. Nay ngày Ra hiển thị 22/12, ngày công vẫn là 21/12. Đổi ngày Ra không làm dịch ngày Vào. Biểu mẫu báo nếu ngày Ra chọn thủ công mâu thuẫn với hai giờ đã nhập. Kiểm tra thêm thao tác bỏ và thêm lại dòng Vào trong Chrome HELIOSOFFICIAL. Trang chi tiết hiển thị đúng hai ngày.
- Tại sáu mốc, đối chiếu 832 giá trị nghiệp vụ trên các trang SHIFTS, DATES, MONTH và CHECKINOUTS của mẫu mặc định, gồm cả ngày hôm sau. Chuẩn hóa giờ chốt đến phút ở CHECKINOUTS. Đối chiếu thời điểm có giây ở SHIFTS. Khớp 832/832 trên tệp xuất và 832/832 khi tính lại bản sao HOFF bằng LibreOffice Calc. Kiểm tra riêng 12 tệp HOFF của hai mẫu và 12 bản sao Calc, gồm từng khoản phạt. Không đối chiếu ID nội bộ hay danh mục nhân sự khác hệ thống.
- Sau hoàn duyệt đơn, 6.937 ô trên Trial khớp lúc chỉ có lịch. Sau hoàn duyệt cả lịch, 95 ô của dòng nhân viên và 6.842 ô có dữ liệu trên 8 trang tính, gồm 2.798 công thức cùng giá trị lưu, khớp trước khi tạo lịch. Không có chốt gốc cần dọn.
