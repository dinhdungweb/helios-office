# Phase 5 — Thiết kế bảng lương

**Bản nháp kỹ thuật ngày 02/12/2026.** Kế toán và HCNS cần duyệt các quy tắc nghiệp vụ trước khi viết engine. Phase 5 triển khai khi Phase 2, 3 và 4 đã đóng. Task 24 của Phase 2 đang chờ một tháng log máy chấm công và bảng công đối chiếu của HCNS. Giai đoạn thiết kế có thể dùng dữ liệu giả lập. [Roadmap](../roadmap.md#phase-5--lương-bảo-hiểm-thuế) · [Task 24](../plans/phase-2.md#2g-đối-chiếu-và-đóng-phase).

## Dữ liệu đầu vào

| Nguồn | Cách dùng |
|---|---|
| Kỳ công đã chốt (AT-17) | Đọc công, giờ làm thêm và ngày nghỉ theo từng ngày trong kỳ lương. Ghi lại từng tháng công và thời điểm chốt. Nếu kỳ lương đi qua hai tháng, kiểm tra đủ cả hai tháng và lấy đúng khoảng ngày. |
| Hồ sơ lương (PY-07) | Dùng các dòng có hiệu lực tại từng ngày để tách giai đoạn khi nhân sự đổi lương giữa kỳ. Tái sử dụng quy tắc hiệu lực của `SalaryProfilesService.salaryAt`. |
| Hồ sơ nhân sự và hợp đồng | Xác định khoảng đủ điều kiện tính lương trong kỳ, bao gồm ngày vào, ngày làm việc cuối và các thay đổi hợp đồng có hiệu lực. |
| Điều chỉnh (PY-13, PY-14) | Chỉ lấy khoản được áp dụng cho kỳ và đã đủ điều kiện duyệt. Lưu nguồn khoản thưởng, phạt và tạm ứng để tránh tính hai lần. |
| Thuế và bảo hiểm (PY-11, PY-12) | Gắn phiên bản chính sách theo kỳ, dữ liệu người phụ thuộc và căn cứ tính đã được kế toán xác nhận. |

`AttendancePeriod.lockedAt` chỉ có ý nghĩa cùng phạm vi tháng của nó. `PayrollCycle.lockedAttendanceAt` hiện có là một mốc tổng hợp. Đề xuất lưu riêng danh sách tháng công đầu vào và kiểm tra lại các mốc chốt khi chạy job, duyệt và công bố. Nếu tháng công được mở lại sau lần tính nháp, báo kỳ lương cần tính lại. Giữ nguyên phiếu đã công bố, điều chỉnh qua kỳ bổ sung có audit.

## Thành phần và mẫu bảng lương

- **PY-05.** Giữ mã ổn định của các khoản lương/phụ cấp hiện có, thêm khấu trừ và phân biệt nguồn giá trị đến từ hồ sơ, điều chỉnh hay công thức. Khấu trừ là giá trị không âm được trừ khi tính thực nhận. Quyền quản lý hồ sơ lương và quyền cấu hình công thức cần được xác nhận riêng.
- **PY-06.** Mỗi mẫu có phiên bản. Mẫu kiểm tra công thức trước khi kích hoạt. Kỳ lương đã tính giữ phiên bản mẫu để truy vết. Mẫu tiếp theo dùng phiên bản mới.
- Công thức tham chiếu mã khoản hoặc biến đầu vào trong danh sách cho phép, dùng số thập phân, phép toán và các hàm có định nghĩa rõ. Không thực thi mã nguồn do người dùng nhập. Phát hiện mã lạ, vòng lặp, chia cho 0 và công thức sai kiểu. Tính theo thứ tự phụ thuộc. Dùng bộ phân tích công thức chung với AT-27, giữ riêng danh sách biến của từng phân hệ.
- Giữ phép tính trung gian ở dạng thập phân. Cấu hình mốc và cách làm tròn cho từng nhóm tiền sau khi kế toán xác nhận. Lưu ngữ cảnh làm tròn của kỳ để đối chiếu khi cần.

### API tính thử mẫu (PY-06)

`POST /api/v1/payroll-templates/preview` nhận cấu hình cột và dữ liệu thử của từng giai đoạn, theo thứ tự thời gian. API cần quyền quản lý kỳ lương và dùng bước xác thực lương theo chính sách. Luồng cấu hình tham khảo cách 1Office lấy giá trị theo cột và tổng hợp dòng khi dữ liệu thay đổi giữa kỳ. [Hướng dẫn Loại bảng lương](https://1office.vn/support_feature/loai-bang-luong-2).

- `columns` gồm `key`, `label`, `source`, `value` (tùy nguồn), `aggregate` và `showOnPayslip` (mặc định bật). Nguồn `system` tham chiếu biến có sẵn, `formula` tham chiếu từ khóa của cột, `constant` nhận hằng số, còn `import` nhận giá trị nhập cho từng dòng.
- `segments` chứa `systemValues` và `importedValues`. Dùng chuỗi số thập phân với dấu chấm. Ví dụ một cột hệ thống tham chiếu `CAL_WORKDAY` và nhận giá trị `"8.5"` trong `systemValues`.
- Công thức hỗ trợ `+`, `-`, `*`, `/`, ngoặc, `SUM`, `MIN`, `MAX` và `ROUND`. Kết quả dạng chuỗi thập phân theo từng giai đoạn và tổng hợp theo `sum`, `min`, `max` hoặc `last` ở từng cột. Chỉ làm tròn khi công thức yêu cầu `ROUND`.
- Lượt tính thử nhận giá trị từ request. Mẫu lưu cấu hình riêng. Lấy kỳ công đã chốt, áp chính sách thuế/bảo hiểm và công bố phiếu lương thuộc các bước sau.

### Lưu mẫu và phiên bản (PY-06)

- Mã mẫu duy nhất và cố định sau khi tạo. Mỗi lần đổi tên hoặc cấu hình cột tạo một bản mới. Chỉ lưu cấu hình, gồm tên, từ khóa, nguồn, công thức, cách tổng hợp và hiển thị trên phiếu. Các giá trị nhập để tính thử không được lưu vào mẫu.
- Khi lưu, API kiểm tra cú pháp, từ khóa nguồn và thứ tự phụ thuộc. Công thức có đủ hằng số được kiểm tra kết quả ngay. Công thức dùng dữ liệu hệ thống hoặc nhập tay được đánh giá khi có đầu vào. Yêu cầu sửa và ngừng sử dụng phải gửi số phiên bản đang xem. API trả 409 khi phiên bản đó đã cũ.
- Người có quyền quản lý lương có thể đọc phiên bản cũ, sửa bản mới nhất và ngừng sử dụng mẫu. Audit ghi tài khoản, số phiên bản và trạng thái.
- Khi tạo kỳ theo tháng, khóa ngoại ghép trỏ đến mã định danh mẫu và số phiên bản. API từ chối phiên bản đã cũ hoặc mẫu đã ngừng dùng và chỉ cho tạo một kỳ mỗi mẫu mỗi tháng. Kỳ cũ chưa từng có phiên bản vẫn có thể xem trong danh sách. Engine tính lương sẽ đọc cấu hình qua khóa ngoại này.

## Tính, duyệt và công bố

### Tính thử từ bảng công đã chốt (PY-08)

`POST /api/v1/payroll-cycles/:id/preview` nhận `employeeId`, các giá trị thử tùy mẫu gồm `standardWorkdays`, `basicSalary`, `insuranceSalary` và `importedValues`. Giá trị thử là chuỗi số thập phân. API dùng quyền quản lý lương, phạm vi nhân sự và bước xác thực lương theo chính sách.

- Chỉ áp dụng kỳ nháp đã gắn mẫu. Đọc mẫu, từng tháng công và dữ liệu từng ngày trong cùng một snapshot giao dịch. Tháng chưa chốt hoặc thiếu ngày trong thời gian làm việc sẽ báo lỗi. Một kỳ có thể đi qua nhiều tháng.
- Một dòng tính thử cộng riêng công làm việc, nghỉ có lương và phút OT của kỳ. Công chuẩn, mức lương và cột nhập tay vẫn lấy từ request. Chưa tách giai đoạn đổi lương hay áp quy tắc chi trả thật.
- Phản hồi và audit ghi phiên bản mẫu, tháng công, thời điểm chốt và khoảng ngày làm việc đã đọc. Audit không lưu số tiền và kết quả. API không sinh phiếu lương hay đổi trạng thái kỳ.

### Luồng tính lương chính thức

1. Tạo kỳ nháp, chọn mẫu và phạm vi nhân sự. Kiểm tra kỳ công, dữ liệu lương, cấu hình và người có dữ liệu thiếu.
2. Tính theo thứ tự phụ thuộc của mẫu. Xác định khoản thu nhập, căn cứ áp dụng chính sách, khoản khấu trừ và thực nhận. Báo lỗi theo nhân sự và khoản cụ thể khi thiếu dữ liệu, thay vì mặc định đưa về 0.
3. Mỗi lần tính giữ phiên bản dữ liệu và đầu vào cần tái hiện. Job chạy lại cùng đầu vào phải cho cùng kết quả. Chỉ thay kết quả nháp sau khi lần tính mới hoàn tất. Điều chỉnh tay lưu riêng, có lý do và cảnh báo nếu lần tính lại làm thay đổi căn cứ.
4. Chốt kết quả, trình duyệt qua engine hiện có, rồi công bố phiếu lương đã duyệt. Nhân viên chỉ thấy phiếu của mình sau công bố. Bên xem bảng lương theo kỳ cần quyền phù hợp, phạm vi dữ liệu và bước xác thực bổ sung nếu chính sách yêu cầu.

## Quyền và dữ liệu nhạy cảm

`PayrollItem` hiện có giá trị tổng dạng `Decimal` và phần chi tiết `payload` dạng JSON. Trước khi ghi bảng lương thật, thiết kế schema phải bao phủ mã hóa tổng tiền và chi tiết, chuyển dữ liệu cũ nếu có và tránh trả trực tiếp hàng Prisma qua API. Tái sử dụng CORE-21 và cơ chế step-up hiện tại của API lương. Audit ghi người thao tác, kỳ và mục thay đổi. Giữ giá trị lương, khóa mã hóa và thông tin người phụ thuộc ngoài nhật ký. [Thiết kế CORE-21](employee-profile-contract.md#6-mã-hoá-dữ-liệu-nhạy-cảm-core-21).

## Các quyết định cần kế toán và HCNS xác nhận

| Quyết định | Nội dung cần chốt |
|---|---|
| Kỳ lương và kỳ công | Có kỳ lệch tháng không, ngày chốt, ngày chi trả và xử lý thay đổi sau chốt |
| Công chuẩn và tính theo tỷ lệ | Căn cứ công chuẩn, ngày vào/ra giữa kỳ, nghỉ có lương hoặc không lương, thay đổi lương giữa kỳ |
| Làm thêm và điều chỉnh | Cách dùng phút OT đã duyệt, khoản thưởng/phạt, tạm ứng và khoản hồi tố |
| Thuế, bảo hiểm và làm tròn | Nguồn cấu hình chính thức, ngày hiệu lực, căn cứ tính, mốc làm tròn và bộ kết quả đối chiếu |
| Quyền và công bố | Người cấu hình công thức, tính, duyệt, công bố, sửa tay, xuất và xem phiếu |

## Kiểm thử trước khi dùng thật

- Dữ liệu giả lập bao phủ người làm đủ kỳ, vào/ra giữa kỳ, đổi lương giữa kỳ, kỳ vắt qua hai tháng công, mở lại kỳ công, thiếu dữ liệu và chạy lại job.
- Đối chiếu theo từng khoản trên bộ mẫu độc lập do kế toán xác nhận. Thử quyền giữa hai phòng ban và quyền tự xem phiếu sau công bố.
- Khi có dữ liệu, chạy song song một kỳ lương thật với bảng kế toán và xử lý từng sai lệch trước khi nghiệm thu Phase 5.
