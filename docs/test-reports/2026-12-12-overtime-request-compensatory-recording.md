# AT-27 / AT-36 / LV-34 — ghi nhận làm thêm theo từng dòng

Ngày kiểm tra: 12/12/2026. Worktree `codex/AT-26-27-36-completion`, QA API4182/web3183/Chrome3184, DB clone `helios_at262736_qa_20261211`. Chưa production; ba AT còn partial.

## Bằng chứng Trial

- Đơn QA542, nhân sự giả lập QA13152, ngày11/12/2026 18:00–20:00, Chốt=Không. Người duyệt bước cuối có hộp **Duyệt Đơn làm thêm**, giờ sử dụng theo tháng/năm (không gồm đơn đang duyệt), lựa chọn **Tính công/Nghỉ bù từng dòng**, ý kiến, hai nút Duyệt/Không duyệt.
- Duyệt cuối thành Nghỉ bù: mẫu QA552 tính100% cho `SHIFTS!WORKHOUR_NB=0`, `SHIFTS!CAL_WORKHOUR_NB=0`, `OVERTIMES!WORKHOUR_NB=2`, `OVERTIMES!CAL_WORKHOUR_NB=2`.
- Hoàn duyệt, chọn Tính công ở cùng dòng cuối, duyệt lại: NB=0, `SUM(OVERTIMES!WORKHOUR)=2`. Lựa chọn cuối quyết định nguồn, không dùng kiểu ban đầu cho cả đơn.
- Đã hoàn duyệt542 về Đang duyệt (bước trước còn duyệt), khôi phục đủ sáu tên/VAR/công thức mẫu552, tính100% về `[8,1.9997222222222,0,0,0,0]`. Cấu hình qua ngày Trial vẫn0, không để hiệu lực đơn QA trong kết quả tính.
- Mở lại đúng542 trong phiên này, đo DOM thực tế: vùng thông tin chung grid gap24/padding16, trạng thái Đang duyệt nền `rgb(205,224,255)`, chữ `rgb(43,106,209)`, cao20/radius4/font11. Không suy màu từ tên tone của Helios.
- Sửa542 khi bước trước còn duyệt trả **Không thể sửa đơn đã được duyệt**. Đã hoàn duyệt bước còn lại trước các phép đo Chốt=Có sau đó, rồi khôi phục trạng thái.
- Phép thử tiếp theo đã hoàn duyệt bước còn lại, đặt Chốt=Có và Nghỉ bù cho542 rồi duyệt cả hai bước. Với khoảng18–20 không có chấm vào/ra, mẫu552 tính100% trả hai công thức NB/CAL_NB **trống**, bốn cột quỹ bù đầu kỳ/đã dùng/số giờ thêm/cuối kỳ đều0. Không được coi duyệt2giờ là đã làm2giờ trong trường hợp này.
- Đã hoàn nguyên sau phép thử Chốt: hoàn duyệt hai bước, trả Kiểu=Tính công/Chốt=Không, duyệt đúng một bước về Đang duyệt như trước; trả nguyên tên/VAR/VALUE hai cột thử. Mẫu552100%, sáu cột gốc và kết quả `[8,1.9997222222222,0,0,0,0]` đã xác nhận, quỹ bù0.

- Mẫu dương Chốt=Có: thêm hai chốt **QA13152** ngày11/12 18:30Vào/19:30Ra, giữ nguyên06:00Ra và chốt10/12 22:00Vào. Đơn54218–20 được duyệt Nghỉ bù trả NB1/CAL_NB1; hoàn duyệt cuối, chọn Tính công trả NB0/paid1. Mẫu552100% ở cả hai phép đo. Quỹ mặc định vẫn0; điều này chưa chứng minh quy tắc cộng quỹ vì hồ sơ mới không xuất hiện trong bảng tổng hợp quỹ.
- Đã khôi phục542 về Đang duyệt, Kiểu=Tính công/Chốt=Không; khôi phục552 đủ sáu tên/VAR/VALUE, tính100% về `[8,1.9997222222222,0,0,0,0]`. Hai chốt18:30/19:30 chỉ còn trên hồ sơ QA để dùng lại; không sửa chốt của nhân sự thật.
- Đọc trực tiếp cấu hình Nghỉ bù: bật, tỷ lệ1, hết hạn tháng3 năm sau, các nhóm đối tượng để trống, chốt thủ công/quyền quản lý tất cả. Không lưu thay đổi cấu hình. Đã thử riêng543/QA13147 ngày11 rồi12/12, tính bảng công100% và quỹ theo tháng nhưng vẫn0; chưa dùng số0 làm quy tắc trả kết quả. Đã hoàn duyệt543 và khôi phục551/roster/kết quả100.

## Thực hiện

- Luồng duyệt nhận DTO từng cửa sổ ngày/giờ/kiểu, kiểm tra trùng/thiếu/đổi dòng, yêu cầu phiên bản đã xem. Chỉ quyết định thực sự hoàn tất quy trình được ghi đè; nhánh, người duyệt thay, tự bỏ qua và chế độ tất cả dùng cùng hàm đi quy trình với lệnh duyệt thật.
- Payload cuối, quỹ nghỉ bù, adjustment, audit và trạng thái duyệt lưu trong cùng giao dịch. Dòng Tính công không cộng quỹ; dòng Nghỉ bù không thành paid OT. Đổi từ đề xuất Nghỉ bù sang Tính công bỏ tín dụng dự kiến.
- Form tạo/sửa giữ Kiểu và Chốt độc lập từng dòng; vẫn nhận hai trường cấp đơn của dữ liệu/API cũ. Adjustment lưu yêu cầu của dòng để một dòng Chốt=Có không mượn chốt tổng hợp của dòng khác trong cùng đơn.
- Nguồn mẫu bảng công nhận cửa sổ NB từ đơn đã duyệt, chia ngày theo cấu hình OT hiện có. Tách riêng khỏi phút NB của ca để không ghi lại tín dụng khi chạy tính công. Snapshot vẫn giữ nguồn cho kỳ chốt và cách trả thiếu dữ liệu lịch sử hiện có.
- Hộp duyệt dùng ModalDialog/FormSelect chung. Bước trước chỉ xem giờ sử dụng; bước cuối được chọn từng dòng. Thống kê là tổng đơn pending/approved có thật, trừ đơn đang xem. Chưa cấu hình quỹ trả lỗi và giữ nguyên đơn.
- Chi tiết OT: đúng chín cột đã quan sát, không dùng grid bốn cột cho chín ô. Thông tin chung hai cột theo thứ tự Trial, có người duyệt/bước duyệt/mô tả; bảng Chi tiết trước Đính kèm, trường tùy chỉnh có dữ liệu nằm ở khối riêng. Không dựng thêm khối người theo dõi trống cho người không có thao tác.

- Chốt=Có lấy giao của cặp chốt thật/đơn checkin-out đã duyệt với khoảng được phép. Chốt mượn từ dòng khác và chấm công tự động không thỏa điều kiện này. Giữ yêu cầu từng dòng và đọc cờ gốc cho adjustment cũ, cả khi tắt chức năng mượn chốt OT.
- Quỹ theo yêu cầu Chốt dùng thời gian thực tế và cách quy đổi đã lưu trên đơn. Tính lại đối chiếu tổng nguồn đã lưu của các ngày thuộc đơn với sổ cái; nguồn lịch sử thiếu thì giữ quỹ, không tự suy0. Duyệt, hủy và tính lại dùng cùng khóa theo đơn. Có audit riêng cho thay đổi quỹ do tính lại.

## Kết quả API và DB thật

`/tmp/at262736-request-nb-api-final2.log`:

- Cấm sửa kiểu ở bước trước, phiên bản cũ và dòng trùng; lỗi giữ nguyên bước/phiên bản trong DB.
- Hai lệnh duyệt đồng thời cùng phiên bản: đúng một201, một409; một tín dụng0,25 ngày.
- Hai dòng được duyệt cuối: NB2/CAL_NB2/paidOT2, SHIFTS_NB0. Lựa chọn ban đầu và yêu cầu Chốt mỗi dòng được giữ riêng; quyết định cuối đổi cả hai kiểu được áp dụng đúng.
- Tính lại hai lần: tín dụng đơn vẫn một, không có ledger `shift-ot:` của nhân sự QA này.
- Chốt mẫu, hủy đơn, tính lại: mẫu đã chốt vẫn NB2/paid2. Mở chốt: NB0/paid0. Tổng tín dụng và thu hồi của đơn bằng0.
- Đề xuất ban đầu Nghỉ bù nhưng duyệt cuối Tính công: paid2/NB0, không phát sinh ledger nghỉ bù.
- Không tạo tài khoản nhân sự, không chạy worker tổng, không gửi email QA cho seed user. Workflow thử chỉ có tài khoản admin hiện tại và đã trả draft; cấu hình quy đổi đã khôi phục.

`/tmp/at262736-request-nb-safari-proof.log`: đơn đã được bấm Duyệt trên Safari `06780ff3-3de0-4150-bb7c-75b2409feff7` đọc lại API/DB và tính thật ra NB2/CAL_NB2/paid2, một tín dụng0,25, ledgerca0. Sau kiểm chứng đã hủy đúng đơn thử, khôi phục policy QA=null/limits{} và tạo fixture pending riêng để kiểm tra bố cục.

`/tmp/at262736-request-nb-early.log`: fixture bước trước có canRecordRows=false, tổng giờ tháng/năm đều4 từ đơn pending khác, không cố định số0.

## Safari đã thao tác

- Giữ đúng cửa sổ QA/tab4, không dùng ba tab người dùng hoặc tab Trial thứ5. Phiên hết hạn được đăng nhập bằng thông tin Safari đã lưu.
- Hộp cuối: hai dòng chọn độc lập NB/work, đã bỏ nhãn lặp chữ giờ; chiều rộng584/header48/ô chọn48/ô ý kiến48, menu nổi nằm trong viewport. Escape không lưu và trả focus về nút Duyệt.
- Khi chưa cấu hình quỹ, Duyệt báo lỗi rõ và giữ nguyên đơn. Mở cấu hình, bật quỹ QA riêng/480 phút, lưu thành công rồi duyệt lại; chi tiết hiển thị NB/work và0,25 ngày. Tải lại dữ liệu qua API xác nhận đúng.
- Bảng chín cột giữ tiêu đề và từng dòng tương ứng, không rơi ô xuống hàng kiểu grid bốn cột. Bố cục sau sửa có tiêu đề Đơn làm thêm, tám trường thông tin chung và Mô tả, trạng thái Đang duyệt, khối Chi tiết trước Đính kèm. Khối màu/spacing cuối và bước trước cần kiểm tra lại trên bản build cuối trước commit.

## Kiểm tra tự động

- 1.527 kiểm thử đơn vị/187 suite; 115 tích hợp/18 suite; 65 UI policy.
- Typecheck API/web, build API và webpack đạt. Lint0 lỗi; hai cảnh báo biến không dùng sẵn có trong employee-days/form OT.
- Các kiểm thử mới bao gồm ghi từng dòng, dòng sai/trùng, last/all approvals, hoàn tất giao dịch, tách ngày NB, không mượn chốt cho dòng yêu cầu Chốt.
- Chờ ghi kết quả Safari build cuối, audit strict và detect_changes trước commit.

## Phạm vi còn mở

Chốt=Có đã có mẫu dương một giờ trên Trial và API QA đã sửa theo thời gian thực tế. Còn cần đối chiếu cách lấy chốt không phân loại/qua hai ngày và cách phân bổ quỹ qua nhiều tháng; sổ cái hiện cộng/điều chỉnh theo năm, báo cáo lịch còn phân bổ theo khoảng đăng ký. Không coi kiểm tra một ngày là đầy đủ toàn bộ quỹ. Phép thử543 đã hoàn duyệt về Chờ duyệt; mẫu551 trả lại riêng13148, tính100% và encodedHAS100; quỹ13147 tính lại về0. Không còn hiệu lực phép thử. UI tạo OT còn danh mục lý do/GPS/Wifi và quyền; cấu hình quỹ còn tỷ lệ, hạn dùng, đối tượng và bố cục Trial. Hậu kiểm màu/spacing, bước trước và form hai dòng trên bản build cuối còn bị chặn vì công cụ native Safari không tìm thấy cửa sổ; câu hỏi thông tin đang chờ trả lời. Ba AT vẫn partial, chưa production.

## Phép thử API Chốt thực tế ngày12/12

`/tmp/at262736-request-actual-api-final.log` đạt trên API4182/DB clone: thiếu chốt NB0/quỹ0; chốt18:30–19:30 trong đơn18–20 cho NB1/CAL1; paid row thực tế1h cộng dòng NoChốt1h thành paid2. Hai lần tính đồng thời chỉ có một bút toán0,12 ngày theo định mức đã lưu480phút. Sửa giờ ra19:00 thành NB0,5/quỹ0,06; mẫu chốt giữNB1, mở chốt lấy0,5. Vào17:30/ra19:30 cắt còn1,5h/quỹ0,18. Mất giờ ra không lấy lần vào của dòng sau làm đủ cặp. Hủy đồng thời tính lại và chạy lại không hồi sinh quỹ; tổng hoàn0. Đã hủy đơn thử, dọn đúng các raw log tạo bằng harness, khôi phục policy QA, workflow draft; không tài khoản/email/worker tổng.

Bản mới nhất: **1.546 unit/189 suite**, **115 E2E/18 suite**, API typecheck/build đạt. Lint toàn repo0lỗi/85cảnh báo sẵn có. Web mới đã build và chạyQA3183/Safari3184; Safari cuối còn chờ vì không thấy cửa sổ. Chrome QA cùng hồ sơ Trial đang ở login, chưa giả lập đăng nhập. Chưa detect/commit/push nhóm mới.

## 12/12/2026 — AT-26, AT-27, AT-36 và LV-18, LV-34 trên Chrome

Theo yêu cầu của chủ dự án, AGENTS.md dùng Google Chrome cho cả Trial và Helios. Đã cập nhật cùng nội dung ở checkout gốc và nhánh `codex/AT-26-27-36-completion` (9d0ba27). Các ghi chú trước đây về yêu cầu mở Safari đã hết hiệu lực.

- Đối chiếu Chrome HELIOSOFFICIAL trên Trial, đơn 542 và Tạo mới đơn làm thêm cho người khác. Chi tiết gồm 9 cột. Lý do có tìm kiếm, Tạo nhanh, popup 620 px với tên và trạng thái, tối đa theo tuần/tháng, yêu cầu chốt, phòng ban, vị trí, người dùng, mô tả và nhiều cặp Nghỉ từ/Nghỉ đến. Đã mở thêm một dòng nghỉ trên bản nháp, không lưu Trial. GPS và Wifi là hai trường tìm kiếm chọn nhiều. Chưa chứng minh được trường hợp chọn địa điểm có kết quả trên Trial.
- Helios thêm danh mục lý do, kiểm tra quyền cấu hình và phạm vi, giới hạn số lần, ngoại lệ theo người dùng, chốt bắt buộc, loại trừ nghỉ giữa giờ. Trường GPS/Wifi đọc danh mục hoạt động theo cấu hình, chỉ trả mã định danh, tên và loại, xác thực lại khi lưu. Bộ chọn nhiều dùng component chung. Toàn bộ các dòng dùng chung thanh cuộn ngang. Hai migration mới đã áp dụng trên DB QA riêng.
- Tách cặp chốt trước khi gộp đầu/cuối, tránh ghép hai ca ban ngày không nhãn thành tăng ca đêm. Lưu số phút nghỉ bù theo ngày gốc trong giao dịch cấp quỹ và tính lại. Bảng phân ca loại dòng tính công khỏi quỹ bù, đọc số giờ từ phút thay vì đổi ngược ngày đã làm tròn. Dữ liệu lịch sử thiếu nguồn phút dùng phân bổ sổ cũ. Số dư ngày vẫn giữ độ chính xác 0,01 ngày.
- Trên API và DB QA, một giờ thực cho 1 giờ hiển thị và 0,12 ngày. Sửa chốt lần lượt thành 0,5 và 1,5 giờ rồi hủy về 0. Kiểm tra đơn khác 18–20 giờ, nghỉ 18:45–19:00 còn 105 phút, chốt 18:30–19:30 cho NB và CAL_NB cùng 0,75 giờ, hai dòng tính công cộng 2 giờ, quỹ 0,09 ngày. Đã hủy và kiểm tra tổng ghi sổ bằng 0. Lý do thử đã tắt, cấu hình QA được khôi phục.
- 1.558 unit, 115 tích hợp và 65 kiểm thử quy tắc UI đạt. Typecheck, build API và webpack web đạt. Lint 0 lỗi, 84 cảnh báo. Audit chức năng 0 lỗi. GitNexus so với origin/main báo mức rất cao trên 584 luồng trước khi thêm các tệp mới vào staging.
- Chưa nghiệm thu giao diện mới sau đăng nhập trên Helios Chrome. Chưa đối chiếu đủ năm nguồn lọc hệ thống, nhập dữ liệu liên kết, HAS_PENALTY có giá trị 1, điều kiện phát sinh quỹ bù trên Trial, ca qua đêm phức tạp và luồng tự tạo đơn theo phạm vi. Ba AT vẫn partial, chưa phát hành.
