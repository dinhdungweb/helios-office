# AT-27 / AT-36 — nguồn giờ nghỉ bù cố định, 12/12/2026

## Bằng chứng Trial

Cùng hồ sơ Chrome Dũng, chỉ dữ liệu thử. Ca mới962 `QA_AT27_NB_1212` có ca chính22:00–23:00 (1giờ/1công), ca làm thêm23:00–06:00 hôm sau, kiểu Nghỉ bù,7giờ/0.875công và bật Tính giờ ca làm thêm theo ngày của ca chính. Không tự nhận ca, không tự chấm, không đặt phòng ban/GPS áp dụng.

Kế hoạch1090 `QA AT27 nghỉ bù import A 1212` nhân bản từ1089, chỉ nhân sự giả13152/ngày10/12/ca962. Duyệt qua Quy trình duyệt→Thực hiện→Duyệt, đã xác nhậnĐã duyệt. Không sửa kế hoạch1089 hoặc caCA_C960. Dùng lại chốt QA22:00ngày10/06:00ngày11, không thêm chốt/người/tài khoản.

Bốn hằng số MONTH trên mẫuQA552 được thay tạm để đo riêng nguồn. Sau Tính toán và tải lại100%, kết quả:

| Nguồn | Kết quả |
|---|---:|
| SUM(SHIFTS!WORKHOUR) |1|
| SUM(SHIFTS!WORKHOUR_DAY) |1|
| SUM(SHIFTS!WORKHOUR_NB) |0|
| SUM(SHIFTS!CAL_WORKHOUR_NB) |0|
| SUM(OVERTIMES!WORKHOUR_NB) |7|
| SUM(OVERTIMES!CAL_WORKHOUR_NB) |7|

Không kết luận từ báo cáo0% (giá trị cũ8/1.999722 và cột trống); đã chờ và tải lại mới lấy số trên. Ca nghỉ bù tạo nguồn OVERTIMES, không cộng7vào giờ làm thêm tính công hoặc giờ ca chính.

**Hoàn nguyên đã xác nhận:** khôi phục đủ6công thức/tên/keywordQA552; Hoàn duyệt đúng kế hoạch1090→Đồng ý→Chờ duyệt; tính lạiQA552100% trở8/1.999722/0/0/0/0. Kế hoạch1089/caCA_C giữ nguyên. Ca962và kế hoạch1090 được giữ làm fixture, không xóa vĩnh viễn. Cấu hình chung tách giờ vẫn0 trong toàn phép thử này.

## Thay đổi

Giữ riêng khoảng hiện diện trong fixed overtime kiểu leave, gồm phần chuyển qua ngày theo cấu hình sẵn có; gộp nhiều ca giữ trace và lưu minutes/spans vào policySnapshot. Nối WORKHOUR_NB và CAL_WORKHOUR_NB cho SHIFTS/OVERTIMES theo bảng trên. Bảng nguồn nhận được cả ngày có0giờ làm thêm tính công nhưng có khoảng nghỉ bù. Mỗi khoảng nghỉ bù có WORKHOUR/WORKDAY/WORKMINUTE=0, NB theo số phút thực, nên công thức tổng công hiện tại không cộng trùng.

Reader kiểm tra khoảng giờ/tổng phút, không dựng lại từ chốt đầu-cuối hay định nghĩa ca hiện tại. Snapshot cũ có cờ nghỉ bù nhưng thiếu trace trảnull+issue khi tham chiếuNB. Không có migration/dependency/route mới. HộpTừkhóa dùng nhãn theo bảng, ví dụ0.5ởSHIFTS/2.5ởOVERTIMES và mô tả đã đọc trênTrial; nhãn TODAY/NEXT được sửa đúng “Số giờ làm việc...”.

## Kiểm chứng

4testmới kiểm tra7giờ ca gốc, chia ngày1/6, cặp chốt có khoảng trống chỉ5giờ, trộn2giờ tính công+5giờ nghỉbù, cùng legacy-null. API thật guardclone4182 `/tmp/at262736-nb-api.cjs`: fixture `da240061-72e2-42b6-8b63-a8d59bc9b6a5`, nhân sự `QA-NB-1797065805633`/78c4b657-8b9f-4a23-892a-3a89ec1cba73 không tài khoản. Lưu/mở lại MAIN1/SHIFT_NB0/SHIFT_CAL_NB0/OT_NB7/OT_CAL_NB7/PAID_OT0. Chốt giữ7 khi chốt ra06→05; mở chốt nhận6; khôi phục06 nhận7. Xóa tạm hai trường snapshot→NBnull+issue, main1giữ nguyên; tính lại phục hồi7. Cấu hình clone không đổi none; không chạy worker tổng.

Gates1513unit/187suite,115E2E/18suite,65UI, API+webtypecheck, buildAPI, lint0lỗi/1cảnhbáo importthừa đã có từ trước. Buildwebpack mới cũng đạt. Safari3184 trên /tmp/helios-at262736-nb-o4mskl7l mở reportfixture100%: kéo ngang thấy MAIN1/SHIFT_NB0/SHIFT_CAL_NB0/OT_NB7/OT_CAL_NB7/PAID_OT0, hai cột cố định không bị đè. Mở chi tiết→Từ khóa: bảngCa có đúng nhãn “Số giờ tính nghỉ bù trong ca” và ví dụ0.5; bảngLàmthêm có nhãn “Số giờ làm thêm quy ra nghỉ bù”, ví dụ2.5, CAL_NB mặc định=WORKHOUR_NB. Cuộn cuối popup thấy đủ5cột không cắt nhãn; Escape giữtabcôngthức và trảfocusTừkhóa. Không thực hiện lưu lại cấu hìnhform hoặc gửi thông báo.

## Phạm vi còn mở

Đây là nguồn fixed overtime kiểu Nghỉbù; đơn làm thêm đổi sang nghỉbù, phép/quỹbù đầu/cuốikỳ và toàn bộ tổ hợp phải tiếp tục đối chiếu. Không coi fullAT27đãđủ hoặc đủchuyểnlương. AT26/27/36vẫnpartial, chưa push/production.
