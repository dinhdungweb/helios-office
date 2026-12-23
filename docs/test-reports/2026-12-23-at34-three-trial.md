# AT-34, AT-35 và LV-41 · Đối chiếu ngày 23/12/2026

Đã đẩy [9cc1977](https://github.com/dinhdungweb/helios-office/commit/9cc197794ff411fab072344ca0994769bba0338f) lên main trước khi thử. [GitHub Actions](https://github.com/dinhdungweb/helios-office/actions/runs/51232401708) không chạy được do tài khoản bị khóa vì thanh toán. Không triển khai đợt này.

## AT-34 và AT-35 · Đổi loại hợp đồng, ứng phép, nghỉ dài hạn

Dùng Chrome trên 1Office Trial, [hồ sơ QA 13155](https://trial.1office.vn/apps/timekeep-furlough-furlough/detailperson?personnel_id=13155). Trước thử, hồ sơ đang làm việc, không có hợp đồng khớp, tồn phép bằng 0. Tạo hai bản ghi thử lương 0, không ký số. Bản ghi 7324 học việc từ 15/09 đến 14/11/2026, bản ghi 7325 bán thời gian từ 15/11 đến 31/12/2026.

Tạo [Cài đặt 4](https://trial.1office.vn/settings/timekeep-furlough-settings-general) từ 07/2026 đến 01/2027, giới hạn đồng thời phòng ban và vị trí QA cùng hai loại hợp đồng nằm ngoài Cài đặt 1. Tính theo hợp đồng đầu tiên, 12 ngày/năm, chu kỳ tháng 7 đến tháng 6, cấp đầu tháng, chốt ngày 15, cộng dồn tháng trước, ứng 2 ngày sau 1 tháng. Bật loại trừ nghỉ dài với ngày đi và ngày về đều là 15. Không đổi thứ tự ba chính sách gốc. Sau tải lại, hồ sơ thuộc Cài đặt 4.

Đã đối chiếu bảng năm, tháng 11, chi tiết từng tháng và lịch sử sử dụng. Mỗi ô ghi **phép thực còn + ứng = tổng**. Phép ứng không cộng dồn qua các tháng.

| Trạng thái QA | Tháng 10 | Tháng 11 | Tháng 12 |
|---|---|---|---|
| Hai hợp đồng nối tiếp | 2 + 2 = 4 | 3 + 2 = 5 | 4 + 2 = 6 |
| Duyệt hai bước đơn 1195 | 2 + 2 = 4 | 3 + 2 = 5 | 4 + 2 = 6 |
| Nghỉ không lương dài hạn trong hồ sơ | 0 + 2 = 2 | 2 + 2 = 4 | 3 + 2 = 5 |
| Khôi phục Đang làm việc | 2 + 2 = 4 | 3 + 2 = 5 | 4 + 2 = 6 |

- [Đơn 1195](https://trial.1office.vn/apps/approval-leave-leave/view?ID=1195) dùng lý do “nghỉ khác 2”, không tính công, từ 01–30/10, thời lượng 30 ngày và 0 ngày theo ca. Đợi hết thông báo tính lại rồi mới đọc số. Không suy rộng cho đơn có ngày công theo ca hoặc thay đổi giới hạn 10 ngày/năm của lý do “Nghỉ không lương”.
- Trong [hồ sơ nhân sự](https://trial.1office.vn/apps/personnel-profile-profile/view?ID=13155), chọn Trạng thái → Nghỉ không lương dài hạn từ 01–30/10. Không đóng tài khoản. Lịch sử ghi trở lại 31/10, phép cộng 2 ngày vào 01/11 và 1 ngày vào 01/12. Ngày dồn từ tháng 9 vẫn còn, tháng 10 không sinh thêm. Sau khi đặt Đang làm việc từ 01/10 và tính lại, kết quả khôi phục.
- Đây là phép thử chuyển loại hợp đồng trong cùng kỳ, không đặt ngưỡng 20 ngày làm việc. Ca đôi và ngưỡng 19/20 ngày đã kiểm tra riêng ở Helios. Chưa xác minh trên Trial tổ hợp 20 ngày làm việc thực tế cùng chuyển hợp đồng.
- Sau thử, đơn về Không duyệt, đã xóa hai bản ghi hợp đồng, bỏ tab 4, kiểm tra lại ba tab, không còn hợp đồng và bảng phép về 0, không khớp chính sách. Lịch sử thử còn trên Trial.

## LV-41 · Quỹ nghỉ bù

[Chi tiết 13155](https://trial.1office.vn/apps/timekeep-furlough-compensatory/detailperson?personnel_id=13155) và bảng tháng 12 sau tính lại giữ 3 giờ, chưa chốt. Thử tăng 0 giờ ngày 30/11, Trial từ chối, không tạo bút toán. [Cài đặt](https://trial.1office.vn/settings/timekeep-furlough-settings-compensatory_settings) đang Thủ công. Chọn nháp Tự động và 5 ngày, đọc ví dụ kết thúc kỳ ngày 31 thì chốt ngày 05 tháng sau, tải lại xác nhận vẫn Thủ công. Chế độ này áp dụng toàn hệ thống. Lịch sử cài đặt không cho biết giờ chạy tác vụ.

Trên PostgreSQL riêng, gọi dịch vụ chốt thật bằng đồng hồ thử theo giờ Việt Nam. Lần chạy 23h59m59 ngày 04/12 còn mở tháng 11. Chạy lúc 00h00 ngày 05/12 đã chốt, chạy lại không ghi trùng. Sau hoàn chốt thủ công, ngày 06/12 không chốt lại. Worker Helios chạy lần đầu sau một phút khởi động rồi mỗi giờ. Mốc thử là thời điểm đủ điều kiện khi gọi dịch vụ. Chưa chứng minh giờ chạy của Trial hoặc cam kết worker chạy đúng nửa đêm.

## Kiểm chứng Helios

Không thay giao diện hay schema. Phiên này đối chiếu Chrome trên Trial, phía Helios dùng dịch vụ và PostgreSQL riêng, không chạy lại trình duyệt Helios. Bốn kiểm thử tái hiện lỗi trước sửa. Sau sửa đạt 2.550 API, 160 HTTP và 208 web. Typecheck đạt. ESLint còn 84 cảnh báo, 0 lỗi.

- Lọc chính sách theo loại hợp đồng giao kỳ tính phép trước khi xét thứ tự phạm vi. Bảng công đưa hợp đồng vào cùng bộ chọn. Khi không có hợp đồng đủ điều kiện, không cấp phép theo quy tắc cũ.
- Chi tiết và danh sách dùng cùng cách tính ứng cố định ở tháng đã qua. Chỉ cộng một lần trong mỗi kỳ đủ điều kiện. Quyền ứng khi xin nghỉ vẫn kiểm tra tại ngày yêu cầu. Không suy rộng cho các chế độ ứng khác.
- Giữ phần phép được dồn trước khi bắt đầu nghỉ đến tháng đầu tiên trở lại đủ điều kiện. Không cấp bù cho các tháng bị loại trừ. Thử cả hai tháng nghỉ liên tục và cấu hình không cho cộng dồn.
- Với PostgreSQL tạm, chạy migration, rồi chạy lần lượt attendance-approval.integration.cjs, lv41-days-off.integration.cjs và at34-policy.integration.cjs trong apps/api/test. Đạt 17 đơn, 26 lượt tính lại, kiểm tra khóa quỹ, số dư chi tiết và tổng hợp khi nghỉ, tính lặp và hủy trạng thái. Thử riêng trên cùng dữ liệu hai hợp đồng tháng 11 có một ngày hai ca, đặt ngưỡng 20 ngày. 19 ngày không cấp, 20 ngày cấp 1. Đã dọn DB tạm.
