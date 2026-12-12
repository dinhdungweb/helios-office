# AT-27 — Nguồn giờ qua ngày, 12/12/2026

## Đối chiếu Trial trực tiếp

Dùng cùng hồ sơ Chrome Dũng, extension `1951bb19-d81b-4cca-b6d4-28eeddff181a`. Người dùng cho phép tạm thử hai chế độ tách giờ và khôi phục. **Đã khôi phục cấu hình chung về `ATTENDANCE_OVER_DAY=0`**, tải lại xác nhận và tính lại riêng mẫu QA552 đạt100%, kết quả trở về dòng Không tách bên dưới. Không còn chờ quyền này.

Mẫu QA552 `QA AT27 physical overnight 1212` sao chép từ551, đổi danh sách thành duy nhất hồ sơ thử13152 `QA_AT26_IMPORT_1212_A` (ngày vào01/01/2026). Phân ca thử1089 đã duyệt, ca có sẵn CA_C22:00–06:00, ngày10/12. Hai chốt bổ sung từ tác vụ Cập nhật chốt vân tay:10/12/2026 22:00 Vào,11/12/2026 06:00 Ra; đã xác nhận đúng giá trị trước lưu và popup tổng hợp sau tính có2chốt/8giờ/1công. Không tạo tài khoản hoặc ghi hồ sơ nhân sự thật.

Đã tạo6hằng số MONTH riêng lấy SUM(SHIFTS!từkhóa), lưu và Tính toán lại sau mỗi chế độ:

| Cấu hình Trial | WORKHOUR | WORKHOUR_DAY | TODAY_NIGHT | TODAY_LIGHT | NEXTDAY_NIGHT | NEXTDAY_LIGHT |
|---|---:|---:|---:|---:|---:|---:|
| Không áp dụng tách giờ0 |8|1.9997222222222|0|0|0|0|
| Tách giờ qua ngày1 |2|1.9997222222222|0|0|0|0|
| Tách giờ qua ngày, tính đủ giờ ca2 |8|7.9997222222222|2|0|6|0|

Bốn cột cuối dùng tiền tố WORKHOUR_. WORKHOUR_DAY dùng mốc23:59:59, lệch một giây so với cắt đúng0h. Bốn nguồn TODAY/NEXTDAY chỉ được điền trong chế độ tính đủ giờ ca; không suy từ tên gọi để trả số ở chế độ khác. Kết quả ban đầu mã hóa chung801999722.22222 đã dẫn tới việc tách6phép đo trên, tránh suy đoán từ một tổng mã hóa.

Phân ca thử1088 trước đó gán QA13148 ngày10/12, hồ sơ này bắt đầu12/12 nên Trial không tính: đó là phép thử không đủ hiệu lực, không dùng làm bằng chứng giờ. Để nguyên fixture QA1088; không xóa vĩnh viễn hoặc lùi ngày vào hồ sơ. Mẫu551 và cấu hình ca CA_C không được sửa.

## Thay đổi nguồn tính

Engine giữ khoảng hiện diện đã giao với khoảng làm của ca, trừ nghỉ giữa ca và phần công tác đã được phân bổ. Chỉ giữ trace khi số phút khớp kết quả, không suy từ chốt đầu/cuối khi có nhiều cặp chốt. Lưu cấu hình tách giờ và số giờ/công/đêm của từng ca trước chia ngày; chế độ tính đủ ca dùng nguồn gốc này. Ngày sau tách riêng phần giờ được chuyển tới, kể cả ngày đó có ca khác chưa đi làm; phần chuyển không trở thành giờ của ca mới hoặc công lễ.

WORKHOUR_DAY bỏ alias sai WORKHOUR. Thêm4nguồn TODAY/NEXTDAY quan sát được. Dữ liệu cũ không có trace/cấu hình vẫn null và báo thiếu nguồn khi công thức tham chiếu; kỳ mở cần tính lại, không đoán bằng định nghĩa ca hiện tại. Không có migration, dependency hoặc route mới. Giữ templateSourceVersion1 vì cấu trúc missionCredits không đổi; các trường mới tùy chọn, reader mission cũ vẫn tương thích.

## Kiểm chứng thực tế

API thật trên clone helios_at262736_qa_20261211,4182: fixture85563b67-735b-47d9-ac3b-4a43290ecd8b, hai nhân sự QA-CALENDAR-1797061831271-0/1, không tài khoản. Ba chế độ cho đúng bảng trên tới6chữ số thập phân của interpreter. Trường hợp20:00–08:00 nghỉ01:00–03:00:10giờ, chế độ tính đủ ca có4giờ đêm và2giờ ngày hôm sau. Lưu/mở lại, chốt giữ nguồn, sửa chốt ra06→05 làm kỳ đã chốt giữ6giờ đêm hôm sau, mở chốt nhận5; đã khôi phục chốt06. Bỏ trace của một ngày làm nguồn null+issue, tính lại phục hồi. Hai ca22–06 liên tiếp có số phút ngày [120,480,360], không chia lần hai phần chuyển từ ca hôm trước; công thức SUM(SHIFTS!WORKHOUR) trả4 ở split và16 ở split_full. API thật kiểm chứng cả hai chế độ, xóa đúng các chốt/phân ca tạm do harness thêm và khôi phục dữ liệu gốc. Cấu hình clone cuối cùng về none, tính lại riêng hai hồ sơ thử. Log `/tmp/at262736-calendar-hours-chain-api.log`, kết quả `/tmp/at262736-calendar-hours-modes-result.json`.

Safari3184: đăng nhập lại bằng QA đã lưu, mở báo cáo thật của fixture, cuộn ngang thấy đủ6cột, cột cố định không đè. Sau sửa theo3chếđộ và tải lại phiên, hàng ca22–06 có8/1.999722/0/0/0/0; hàng ca có nghỉ có10/3.999722/0/0/0/0. Trước bước hiệu chỉnh cấu hình, bản vật lý thử đã hiện8/2/2/0/6/0; đây **không phải** kết quả tương đương Trial cuối cùng, không dùng làm bằng chứng chế độ2 đã nghiệm thu UI cuối. Chưa nghiệm thu Safari chế độ1/2 cuối cùng.

Gates cuối:1.502unit/187suite,115E2E/18suite,APItypecheck,buildAPI đều đạt; lint các tệp sửa0lỗi/1cảnh báo import thừa đã có từ trước; auditstrict0lỗi/0route ngoài backlog. Log chain-unit-final, chain-types-final, chain-build-final, chain-e2e-final và audit-final trong /tmp/at262736-calendar-hours-*. API matrix thật đạt. Không có thay đổi mã web nên không lấy build web cũ làm bằng chứng build mới. Safari mở chi tiết mẫu→Từ khóa thấy WORKHOUR_DAY và đủ4TODAY/NEXTDAY, Escape trả focus về Từ khóa và đúng tab công thức.

## Phạm vi còn mở

AT26/27/36 vẫn partial. Ca qua đêm22–06 đã đối chiếu3chếđộ; chưa có phép thử Trial đủ các tổ hợp khoảng nghỉ/nhiều cặp chốt/công tác và chia ngày, nhóm OVER đã nối theo phép đo bên dưới, còn các tổ hợp chưa thử. Nhóm nghỉ bù/GPS/liên phân hệ/HAS_PENALTY dương và5nguồn bộ lọc hệ thống vẫn cần hoàn thiện. Các khoảng trống HR35 trong báo cáo import vẫn còn. Chưa push hoặc production.

## Bổ sung: OVER khác ngày giữa SHIFTS và DATES

Đo trên đúng QA552, thay tạm bốn hằng số cuối bằng SUM(SHIFTS/DATES!WORKHOUR_OVER_NIGHT/LIGHT). Không tách: hai bảng đều0/0; split và split_full: hai bảng đều6/0. Phép đo SUMIFS theo WEEKDAY5 (thứ Năm10/12) nhân100 cộng WEEKDAY6 (thứ Sáu11/12) phân biệt ngày: **SHIFTS=600, DATES=6** trong split_full. Vì vậy SHIFTS OVER ở ca bắt đầu ngày10, DATES OVER ở ngày11. Không suy ngược từ nhãn “ca liền ngày hôm trước”. Sau đo đã khôi phục cấu hình chung0, khôi phục đủ6tên/biểu thức ban đầu củaQA552, tính lại100% và đọc lại8/1.999722/0/0/0/0. Mẫu551 và người thật không thay đổi.

Thêm hai keyword OVER ở đúng hai bảng, không gắn mặc định SUMIFS theo cùng ngày. SHIFTS lấy phần vật lý hôm sau trong cả hai chế độ tách; DATES đọc templateOverHours đã lưu riêng trên ngày nhận, không suy từ tỷ lệ chia công/giờ hoặc cấu hình hiện tại. Dữ liệu cũ thiếu trường này trả null+issue khi dùng từ khóa; kỳ mở tính lại mới phục hồi. Có kiểm tra tháng liền kề, nhiều ca đêm liên tiếp và nguồn không đủ trace. Không thêm migration/route.

API thật `/tmp/at262736-over-api.log`: ba mode và phép đo600/6 đúngTrial, ca nghỉ giữa giờ4đêm/2ngày, kỳ chốt giữ6 sau sửa chốt06→05, mởchốt nhận5; thiếu trace SHIFTS/thiếu templateOverHours DATES trảnull+issue. Đã trả chốt06, dọn đúng phân ca/chốt tạm của chain, policy clone vềnone. Fixture85563b67-735b-47d9-ac3b-4a43290ecd8b hiện12hằng số (6nguồn gốc +6OVER/kiểm tra ngày), vẫn chỉ hai nhân sự QA không tài khoản.

Safari trên webpack mới `/tmp/helios-at262736-over-zne0a59b`: chi tiết→Từ khóa→bảngCa vàbảngNgày đều có hai OVER, ví dụ23/mô tả đúngTrial; TODAY/NEXT có ví dụ23/mô tả vừa bổ sung. Cuộn phần cuối từ điển, Escape trảfocusTừkhóa/tabcôngthức. Đi tới→báo cáo12cột→kéo ngang tới cuối: cột MãNV/Họvàtên cố định không bị đè, ca22–06 hiện8/7.999722/2/0/6/0/6/0/6/0/600/6; ca20–08nghỉ01–03 hiện10/9.999722/2/2/4/2/4/2/4/2/400/4. Đây là nghiệm thu đọc kết quả chế độsplit_full; chế độ được đặt bằng harness chỉ tính riêng haiQA, chưa coi là nghiệm thu thao tác lưu chính sách quaform Safari. Sau nghiệm thu trảclone vềnone.

Gates cuối OVER:1509unit/187suite,115E2E/18suite,65UI, typecheckAPI+web, buildAPI+webpack, lint0lỗi/1cảnhbáo importthừa đã có từ trước. Impact calculateEmployeeDays/toRowHIGH1direct4flows, templateSourceDayHIGH1direct3flows đã báo trước sửa; helperLOW1direct1flow, DayResultMED8direct2flows. sourceDocsUNKNOWN, kiểm tra mã xác nhận đọc bởi keywordDocumentation. Các gaps nhóm nghỉbù/GPS/liênphânhệ/5nguồnlọc/HR35vẫn mở, full3không đóng và chưaproduction.
