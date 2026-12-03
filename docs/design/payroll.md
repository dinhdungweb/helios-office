# Phase 5 — Thiết kế bảng lương

**Bản nháp kỹ thuật ngày 02/12/2026.** Kế toán và HCNS cần duyệt các quy tắc nghiệp vụ trước khi viết engine. Phase 5 triển khai khi Phase 2, 3 và 4 đã đóng. Task 24 của Phase 2 đang chờ một tháng log máy chấm công và bảng công đối chiếu của HCNS. Giai đoạn thiết kế có thể dùng dữ liệu giả lập. [Roadmap](../roadmap.md#phase-5--lương-bảo-hiểm-thuế) · [Task 24](../plans/phase-2.md#2g-đối-chiếu-và-đóng-phase).

## Dữ liệu đầu vào

| Nguồn | Cách dùng |
|---|---|
| Kỳ công đã chốt (AT-17) | Đọc công, giờ làm thêm và ngày nghỉ theo từng ngày trong kỳ lương. Ghi lại từng tháng công và thời điểm chốt. Nếu kỳ lương đi qua hai tháng, kiểm tra đủ cả hai tháng và lấy đúng khoảng ngày. |
| Hồ sơ lương (PY-07) | Dùng hồ sơ có hiệu lực tại từng ngày để tách giai đoạn đổi lương. API tính thử dùng chung quy tắc `rowAt` với `SalaryProfilesService.salaryAt`. |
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

### Danh sách bảng lương (PY-01)

1Office Trial hiển thị cột theo thứ tự dưới đây và có ô chọn ở đầu dòng. Bảng được nhóm theo tháng. [Danh sách 1Office Trial](https://trial.1office.vn/apps/wage-wage)

| Cột theo thứ tự mẫu | Nguồn dữ liệu và phần cần làm ở Helios |
|---|---|
| Tạo bởi | Đọc người thao tác từ sự kiện tạo kỳ. Kỳ cũ thiếu nhật ký có thể hiển thị “—”. |
| % Tính toán | Hiện dùng tỷ lệ người thuộc kỳ đã có dòng lương lưu. Khi có job tính, theo dõi kết quả của lần chạy hiện tại và các trạng thái lỗi, cần tính lại. |
| Tên bảng lương | Đọc từ kỳ. Mở đúng chi tiết kỳ từ tên và menu. |
| Trạng thái | Đọc trạng thái nghiệp vụ của kỳ. Tính xong và chốt là hai mốc riêng. |
| Phòng ban áp dụng | Hiện chọn trong hộp thoại tạo kỳ và lưu tên tại thời điểm tạo để giữ lịch sử. Phạm vi mặc định ở loại bảng lương sẽ bổ sung sau. |
| Vị trí áp dụng | Lưu cùng phạm vi phòng ban. Phân biệt “Tất cả” với kỳ cũ chưa có cấu hình. |
| Nhân sự | Đếm người thuộc kỳ theo phạm vi xem. Với kỳ cũ thiếu danh sách, dùng số dòng lương đã lưu trong phạm vi. |
| Tổng tiền | Dùng tổng thực lĩnh đã lưu theo quyền và đơn vị tiền tệ. Phân biệt chưa có kết quả với kết quả bằng 0. Luồng nhập sẽ cần ánh xạ cột tiền. |
| Ngày tạo | Đọc thời điểm tạo kỳ và hiển thị theo giờ Việt Nam. |

Luồng nhập và luồng tính hàng loạt sẽ ghi kết quả từng người để cập nhật danh sách. 1Office cấu hình phòng ban và vị trí ở loại bảng lương, đồng thời có luồng nhập trực tiếp từ Excel với trường Tổng tiền. [Cấu hình loại bảng lương](https://1office.vn/support_feature/loai-bang-luong-2) · [Nhập và quản lý bảng lương](https://1office.vn/support_feature/quan-ly-bang-luong)

Nghiệm thu trên Safari với cùng dữ liệu thử ở danh sách, chi tiết và file xuất. Bao phủ kỳ cũ, kỳ chưa chạy, tính dở, có lỗi, hoàn tất, chốt và nhập từ Excel. Kiểm tra số tiền và số nhân sự theo quyền. Đối chiếu thêm thứ tự cột, ô chọn, menu chuột phải và toolbar danh sách.

### Tính thử từ bảng công đã chốt (PY-08)

`POST /api/v1/payroll-cycles/:id/preview` nhận `employeeId` và các giá trị thử tùy mẫu gồm `standardWorkdays`, `basicSalary`, `insuranceSalary`, `importedValues` hoặc `importsBySegment`. Giá trị tiền và công là chuỗi số thập phân. API dùng quyền quản lý lương, phạm vi nhân sự và bước xác thực lương theo chính sách.

- Chỉ áp dụng kỳ nháp đã gắn mẫu. Đọc mẫu, từng tháng công và dữ liệu từng ngày trong cùng một snapshot giao dịch. Tháng chưa chốt hoặc thiếu ngày trong thời gian làm việc sẽ báo lỗi. Một kỳ có thể đi qua nhiều tháng.
- Khi mẫu có cột lương cơ bản hoặc lương đóng bảo hiểm, API dùng hồ sơ có hiệu lực theo ngày sau khi kiểm tra quyền xem hồ sơ lương. Mỗi giai đoạn có tổng công làm việc, nghỉ có lương và phút OT riêng. API báo ngày thiếu hồ sơ hoặc thiếu khoản lương mà mẫu yêu cầu.
- Cung cấp `basicSalary` hoặc `insuranceSalary` để dùng chế độ nhập tay một giai đoạn. Công chuẩn do người thử nhập cho cả kỳ và dùng cùng một giá trị ở mỗi giai đoạn. Nếu mẫu có cột nhập tay và tách nhiều giai đoạn, gửi `importsBySegment` với khóa là ngày bắt đầu giai đoạn. Mỗi cột dùng quy tắc tổng hợp đã lưu trong mẫu.
- Phản hồi và audit ghi phiên bản mẫu, tháng công, thời điểm chốt, khoảng ngày làm việc và mã hồ sơ của từng giai đoạn. Audit không lưu số tiền và kết quả. API không sinh phiếu lương hay đổi trạng thái kỳ.

### Luồng tính lương chính thức

`POST /api/v1/payroll-cycles/:id/calculate` dùng phiên bản mẫu đã ghim để tính cho một người từ các dòng dữ liệu HR nhập. Gọi với `save: false` để đọc kết quả và mã phiên kết quả hiện có, gọi với `save: true` để xác minh phiên và tính lại trước khi ghi. Cột thực lĩnh và tổng thu nhập của kỳ được xác lập khi lưu kết quả đầu tiên. Công thức của hàng tổng hợp dùng giá trị đã tổng hợp của các cột tham chiếu. Số được tính chính xác, làm tròn khi công thức yêu cầu. Kỳ và dòng bị khóa ghi sau khi chốt. Lưu đầu vào và kết quả từng dòng dưới mã hóa; lịch sử audit chỉ lưu định danh, số dòng và phiên bản.

1. Tạo kỳ nháp, chọn mẫu và phạm vi nhân sự. Kiểm tra kỳ công, dữ liệu lương, cấu hình và người có dữ liệu thiếu.
2. Tính theo thứ tự phụ thuộc của mẫu. Xác định khoản thu nhập, căn cứ áp dụng chính sách, khoản khấu trừ và thực nhận. Báo lỗi theo nhân sự và khoản cụ thể khi thiếu dữ liệu, thay vì mặc định đưa về 0.
3. Mỗi lần tính giữ phiên bản dữ liệu và đầu vào cần tái hiện. Job chạy lại cùng đầu vào phải cho cùng kết quả. Chỉ thay kết quả nháp sau khi lần tính mới hoàn tất. Điều chỉnh tay lưu riêng, có lý do và cảnh báo nếu lần tính lại làm thay đổi căn cứ.
4. Chốt kết quả, trình duyệt qua engine hiện có, rồi công bố phiếu lương đã duyệt. Nhân viên chỉ thấy phiếu của mình sau công bố. Bên xem bảng lương theo kỳ cần quyền phù hợp, phạm vi dữ liệu và bước xác thực bổ sung nếu chính sách yêu cầu.

## Quyền và dữ liệu nhạy cảm

`PayrollItem` mới từ Excel hoặc nhập tay mã hóa số tiền và dữ liệu cột bổ sung bằng CORE-21. Dòng cũ giữ các giá trị `Decimal` để đọc tương thích. API kiểm tra phạm vi nhân sự và 2FA theo chính sách lương trước khi giải mã. Audit chỉ lưu người thao tác, định danh kỳ và mục thay đổi. Báo cáo từng kỳ giữ số tiền theo đơn vị tiền tệ và tổng hợp theo thông tin tổ chức hiện tại của nhân sự. [Thiết kế CORE-21](employee-profile-contract.md#6-mã-hoá-dữ-liệu-nhạy-cảm-core-21).

## Nhập trực tiếp và kỳ lương thủ công

- Trang Import và lịch sử nằm trong phân hệ Lương. Người quản lý chọn Excel, đặt tên, từ khóa đại diện, tháng, loại và ánh xạ mã nhân sự, họ tên, thực lĩnh, thu nhập. Các cột bổ sung có tiêu đề được giữ khi xem và xuất.
- Xem trước đối chiếu mã, tên, số tiền và phạm vi quyền. Cập nhật kiểm lại tệp, cấu hình và quyền trong giao dịch ghi dữ liệu. Cùng một người gửi lại cùng tệp và cấu hình nhận lại kỳ đã tạo. Lịch sử hiển thị tối đa 100 lần nhập thành công trong phạm vi xem toàn kỳ. Tệp Excel đầu vào dùng tạm để đọc, các giá trị bổ sung lưu dưới dạng văn bản.
- Thêm người từ danh sách hoặc trong chi tiết kỳ, với hai chế độ theo bộ lọc phòng ban/vị trí hoặc chọn từng người. Nhân sự phải có thời gian làm việc giao với kỳ và nằm trong quyền. Người vừa thêm xuất hiện ở nhóm dòng chờ nhập, sau khi có kết quả sẽ được tính vào tiến độ và đủ điều kiện chốt. Các thao tác thêm người, cập nhật số tiền và chốt lấy khóa DB trên cùng kỳ.
- Đính kèm dùng loại tệp riêng theo kỳ lương, kiểm tra quyền toàn bộ kỳ tại API tải lên và tại đường dẫn tải xuống. Mỗi lượt gửi tối đa 10 MB. Người xem được một phần nhân sự sử dụng các bảng tổng hợp theo quyền, phần tài liệu yêu cầu quyền với mọi nhân sự của kỳ.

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
