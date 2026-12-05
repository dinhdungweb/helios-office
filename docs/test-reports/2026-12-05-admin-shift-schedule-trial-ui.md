# AT-07 / AT-08 — Phân ca quản trị theo Trial, 05/12/2026

Trang nghiệm thu local: `http://localhost:3000/user/attendance/shift-schedule`, tài khoản Admin. Nhánh `fix/AT-07-trial-shift-schedule` trên nền AT-16 commit9bb60cf; code riêng đã áp vào root chạy3000, không trộn/chốt payroll dirty. Chưa push hoặc deploy VPS.

## Mẫu trực tiếp

Safari mở sẵn `https://trial.1office.vn/apps/timekeep-attendance-month`, bảng [GTV] HCM (Không điều chỉnh). Quan sát: tiêu đề Bảng phân ca, hàng mô tả khoảng ngày và tác vụ Xem theo/Thời gian/Export/Cài đặt, số bản ghi bên trên, lề16px, header ngày hai tầng, cột TT/Mã NV/Họ và tên/Phòng ban/Vị trí tách riêng, mã ca dạng text theo màu ca, cuối tuần xám, cuộn ngang giữ cột nhân sự. Bấm CA_C của Nguyễn Sơn Hải01/12 mở popup nhỏ có tên/ngày, tên ca/mã ca/22–06. Bộ chọn Thời gian là lịch12tháng có năm trước/sau. Xem theo và dấu cộng không mở tác vụ trong phiên này; chuột phải hiện menu Safari, không thấy trình sửa ca. Không lưu/thay đổi Trial.

## Thay đổi

- Mặc định tháng thay vì tuần; giữ chế độ tuần trong Xem theo và URL view=week. Bỏ bộ tab cá nhân/settings lặp phía trên, toolbar gọn theo bố cục mẫu, tìm kiếm/phòng ban ở đầu trang và có bản mobile.
- Dùng chung layout/token bảng công: header hai tầng, cột nhân sự sticky, hàng38px, cuộn trong khung. Thêm vị trí thật; trước ngày vào làm/sau nghỉ việc trống. Lịch ca tương lai vẫn hiển thị theo cấu hình thật để quản trị phân công.
- Bấm ô mở popup neo gần ô có ca/giờ/nguồn xếp/ghi chú. Người có permission.attendance-timesheets.manage có đường Phân ca ngày này hoặc menu Phân ca→Chọn ô; vẫn chọn theo hàng/cột và Ctrl/Cmd. Người chỉ xem không thấy thao tác ghi. API guard/data scope không đổi.
- Giữ nguyên assign/clear/bulk/default-department và audit/recalc/kỳ chốt. Hộp bulk vẫn yêu cầu preview còn khớp trước khi lưu; chuyển date/select native sang FormDatePicker/FormSelect chung.
- Cột Công tổng là công/giờ dự kiến từ các ca đang áp dụng, trừ giờ nghỉ giữa ca; không phải kết quả chấm công thực tế. API đọc chỉ thêm vị trí, ngày làm việc và workUnits/requiredMinutes; không đổi resolver hoặc schema/migration.
- Export dùng helper CSV chung, xuất người/ngày đang lọc trong phạm vi API đã cho phép. Không có số liệu mẫu hoặc tiến độ100% giả.

## Safari local đã thử

- Trang mặc định12/2026,8 người, lưới31ngày và vị trí đúng (HR Executive/Sales Specialist), đầu kỳ trước khi QA vào làm để trống; mãHC theo màu thật, N ngày nghỉ. Đối chiếu desktop với Trial.
- Hồ sơ local QA_CALC_1796197257345, ngày13/12/2026: bấm ôN→popup→Phân ca ngày này→đúng1ô→CA2→XẾP CA. UI báo Đã xếp ca cho1ô; tải dữ liệu lại thấy đúng hồ sơ này CA2, hồ sơ QA tên trùng khác vẫnN. Chọn lại ô→VỀ MẶC ĐỊNH→UI báo trả1ô, đọc lại thànhN. DB read-only xác nhận không còn ShiftAssignment ở đúng hồ sơ/ngày (count0). Không sửa nhân sự thật, ca mặc định phòng ban hoặc production/Trial.
- Phân ca→Xếp ca hàng loạt/theo lịch lặp: chọn đúng QA bằng checkbox có mã, XEM TRƯỚC báo1người/23ô mới. Bỏ thứT2 làm preview mất hiệu lực và XẾP CA bị tắt. Mở lịch Từ ngày xác nhận picker chung hiển thị trong dialog, Escape/HỦY BỎ; không lưu hàng loạt.
- Tìm HL-002 còn đúng1người; chuyển tháng12/2026→01/2027 vẫn giữ tìm kiếm; Xem theo→Tuần ra đúng28/12/2026–03/01/2027 (7ngày); lọc Phòng HCNS giữ đúng người/phòng ban. Trở lại Phân ca mặc định12/2026 đủ8người.
- Resize Safari từ1810px về khoảng600px: header/actions xuống dòng, ô tìm kiếm còn hiển thị, bảng cuộn riêng, cột dài cắt gọn và bottom nav hoạt động. Cuối lượt Safari có thao tác tay của người dùng nên không điều khiển tiếp các bước phụ; không thay đổi thông tin đăng nhập.

## Kiểm tra và phạm vi còn khác

19 test trong shift-assignments.service/bulk/me đạt, gồm khóa kỳ/phạm vi/ghi lịch/lặp và ca mới kiểm tra vị trí, ngày vào làm theo múi giờ,480phút sau trừ nghỉ giữa ca. Web typecheck/lint/build webpack và API typecheck (client riêng theo schema worktree), root API typecheck và feature audit strict ở cả worktree/root đều đạt. GitNexus detect staged/compare main được soát trước commit. Impact trước edit: API scheduleLOW,1caller/0process; component UI bị index lỗi resolve (cả UID/path sai), không nhận diện được khi chỉ định file, báo CRITICAL395–486caller/44process khi tìm bằng tên. Đã cảnh báo, tìm text xác nhận Board chỉ dùng ở route này và Bulk chỉ dùng trong Board.

Chưa quan sát được UI ghi/lịch lặp trên Trial trong phiên này nên giữ luồng ghi Helios, không kết luận form bulk sao chép hoàn toàn Trial. Các cột Nghỉ phép/Nghỉ bù/Công chuẩn tùy mẫu trong Trial chưa được nối vào bảng Phân ca Helios; không dựng số0 giả. Export hiệnCSV theo dữ liệu đang xem, chưa phải mẫuExcel tùy biến Trial; đã bấm Export thấy Safari yêu cầu quyền tải từ localhost; đã hủy hộp xin quyền, chưa xác nhận file tải thành công. Không kết luận engine/luồng duyệt đăng ký ca thay đổi trong tác vụ UI này.

GitNexus sau index lại: staged13file/36symbol/7flow, riskHIGH; đã đối chiếu diff chỉ thuộc schedule page/board/bulk, component mới, kiểu dữ liệu, schedule read/test và docs. So với main:594file/1640symbol/125flow, CRITICAL do toàn bộ baseline nhánh từ trước, không phải phạm vi patch13file này. Chỉ commit13file nêu trên, không merge main hoặc payroll.
