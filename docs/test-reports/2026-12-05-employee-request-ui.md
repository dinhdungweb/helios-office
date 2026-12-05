# LV-03 — Điều hướng nhân viên và giao diện tạo đơn (05/12/2026)

## Phạm vi và bản mẫu

Đọc trực tiếp Trial trong Chrome: `/apps/approval-{leave,absence,overtime,inout,shiftchange,shiftmore,shiftregister,mission,worktime,resign}-…/add`. Đối chiếu đủ mười loại: xin nghỉ, vắng mặt, làm thêm, checkin/out, đổi ca, tăng ca, đăng ký ca, công tác, làm theo chế độ, thôi việc. Trial đang đăng nhập Lê Việt Thắng; chưa có phiên Trial vai trò nhân viên thông thường để đối chiếu quyền ẩn/hiện. Không gửi hoặc lưu đơn tại Trial.

Safari production trước sửa: browserqfl / QA First Login Browser mở `/user/requests` mặc định “Đơn từ bạn duyệt – Chờ duyệt”, không có link cài đặt quản trị. Đây là hộp mặc định sai, không phải API đã cấp vai trò admin. Người dùng xác nhận đã đăng nhập được sau đổi mật khẩu lần đầu; không đổi mật khẩu trong lượt này.

## Thay đổi

- Điểm vào sidebar/launcher của nhân viên, menu cá nhân và mặc định trang danh sách về hộp `mine`; người được giao duyệt vẫn có hộp `to_approve`. Không đổi permission hoặc nhóm tài khoản.
- Áp bố cục riêng từng mẫu, controls ngày/giờ dùng chung, bộ chọn danh mục có tìm/nhập, mô tả thường/rich, vùng đính kèm có hai nút bên trong, mục liên quan gập/mở và thêm liên kết, footer viết hoa.
- Tăng ca, đăng ký ca, chế độ nối API/handler thật; kèm schema enum work_regime và migration bổ sung. Phụ phí, hạn mức OT, bù phép, trường cấu hình, cloud tệp và tạo hộ lấy dữ liệu qua API có scope/audit, không dùng dữ liệu mẫu UI.
- Checkin/out lưu mô tả riêng lý do. Công tác lưu địa chỉ/lý do/địa điểm; OT giữ nội dung từng dòng. Chi tiết không còn rơi vào bảng ngày nghỉ cho ba loại mới.
- Đổi ca chính mình nhiều ngày lưu trong một đơn, kiểm tra trùng và các ngày có đơn, áp/hoàn tác từng snapshot; giữ tương thích đơn một ngày và bước đồng nghiệp xác nhận.

## Đã kiểm tra bằng trình duyệt

Safari local `http://127.0.0.1:3206`, API 4206, hồ sơ Lê Minh Khang. Mở cả mười form và đề xuất; xem bố cục ~1810px. Đăng ký ca chuyển khoảng ngày ↔ ngày cố định. Kiểm tra bố cục ~830 và ~570px ở tăng ca/làm thêm, footer trên thanh điều hướng di động và lịch nằm trong viewport. Dropdown lý do thôi việc đã xem trực tiếp các lựa chọn Trial; chọn/nhập bằng bàn phím, Escape trả focus.

- GT-2026-000048, id `b92d5ddc-0bcd-4bb0-b1af-5ed6f7050024`: chọn 08:00 bằng popup giờ, thêm giờ ra 17:00, nhập lý do và mô tả, lưu nháp; chi tiết đúng cả hai giờ và hai nội dung riêng.
- DC-2026-000049, id `d2657540-1225-435d-82ef-3400fa23770b`: chọn ca HC cho 05/12 và 06/12, lưu nháp qua UI; chi tiết đủ hai dòng, mở sửa giữ ngày/ca/mô tả. Không gửi duyệt.
- Bấm sidebar Đơn từ từ form: hộp “Đơn từ của bạn” đứng đầu và active, có hai bản nháp QA.

## Kiểm tra mã

318 unit (17 suites) về requests/attendance requests/approval engine/leave/attendance engine; 9 e2e phạm vi dữ liệu; typecheck API/web, build API và audit features strict đạt. Lint các file thay đổi: 0 lỗi, 8 cảnh báo hook có sẵn. Build web webpack cuối đạt. Production đang chờ triển khai và xác minh.

GitNexus upstream impact đã chạy trước các sửa symbol; đã cảnh báo HIGH/CRITICAL cho engine/shared controls/launcher và chi tiết. CLI dùng do không có GitNexus MCP trong phiên. Index không có FTS và có giới hạn flow: không coi thiếu cạnh là không có ảnh hưởng. detect_changes staged/compare main phải chạy trước commit.

## Giới hạn nghiệp vụ cần phân biệt với giao diện

- App có một ca chính/ngày. Đổi nhiều ngày áp dụng đổi trực tiếp ca của chính mình; hoán đổi hai ngày/đồng nghiệp vẫn một cặp mỗi đơn. Checkin/out một ngày, tối đa một giờ vào/một giờ ra. Không biến thao tác thêm dòng thành nhiều đơn ngầm.
- Hạn mức, chế độ, lý do và trường tùy biến phụ thuộc cấu hình Helios; không sao dữ liệu nhân sự/config riêng của Trial. Danh mục chưa có sẵn cho phép nhập giá trị và lưu thật. Khoản phạt checkin tự động chưa có trong Helios nên không hiển thị giả là “Có”.
- Ngày thôi việc = ngày sau ngày làm cuối; giữ guard không hồi tố trước ngày hiện tại. Do đó mặc định sớm nhất có thể khác Trial.
- Đối tượng liên quan hiện là các đơn của người lập được phép đọc (LV-32); không giả lập CRM/dự án. Cloud hiện là các tệp đơn được tài khoản phép đọc (LV-30), chưa phải kho tài liệu riêng.
- Trường cấu hình Trial và panel 1AI không được dựng giả. Đề xuất không nằm trong mười mẫu chọn đơn Trial; chỉ dùng cùng controls/spacing của Helios.

## Production

Chưa triển khai tại thời điểm ghi báo cáo. Sau deploy cần xác nhận bằng phiên Safari browserqfl đang có sẵn, kiểm tra menu vào mine và các form mới; không đăng xuất vì mật khẩu mới do người dùng tự đặt.
