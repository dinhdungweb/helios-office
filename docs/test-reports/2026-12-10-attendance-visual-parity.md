# AT-26/27/37/38 — Đối chiếu và sửa UI ngày10/12/2026

## Nguồn và phạm vi

Đã mở trực tiếp Trial bằng Safari Admin: danh sách mẫu, sửa mẫu550/Thông tin chung/Công thức, Công ăn, Tự động chấm công và báo cáo41/Chi tiết bảng chấm công. Chỉ xem và hủy, không lưu Trial. Sáng10/12 Office đã phục vụ bản a84c75c (APIstatus401 và GUI danh sách mới), nên phản hồi UI còn sai được xử lý như lỗi UI thực tế; không tiếp tục quy về chưa deploy.

Worktree `helios-office-at38`, nhánh `fix/AT-26-trial-visual-parity`. Đây là lượt sửa web; không đổi API, DB, engine hay nguồn công/lương. Các item vẫn partial cho các chức năng/ma trận quyền còn mở trong báo cáo09/12.

## Thay đổi theo thứ tự trang

1. **Danh sách mẫu:** tìm kiếm đưa lên UserFrame header; Enter giữ tab trạng thái và trả kết quả thật. Bỏ nút Thêm mới trong toolbar, dùng Tạo nhanh sẵn có. Tabs50px, toolbar46px, header/bảng theo độ rộng quan sát; chữ dữ liệu14px, hàng54px, người tạo có avatar chữ khi không có ảnh. Menu chuột phải và nút bàn phím/hover vẫn có, Export/Cài đặt có icon. Empty state nằm trong bảng.
2. **Form mẫu:** dọn CSS chồng chéo; vùng nhập550px, control48px, nhãn nổi, chu kỳ/ngày/người xem đúng thứ tự. Hàng người xem giữ độ rộng324/218px; nút thêm dòng tròn24px. Công thức dùng cột270/270/240/250/400px, control48px và khoảng dòng12px, section thu gọn được; Từ khóa mở riêng mà không thu gọn section. Công chuẩn dùng cùng bố cục. Roster dùng ô nhân sự thay được và thông tin tổ chức chỉ đọc, giữ scope và loại trùng.
3. **Công ăn:** ba tab và Xem theo/Thời gian/Export/Cài đặt cùng một hàng; tìm kiếm ở header. Bỏ form lọc lớn và hàng disclosure kỹ thuật khỏi luồng báo cáo. Chọn tháng mở grid trực tiếp bằng chế độ compact của component chung, chọn mẫu/tìm mẫu qua menu. Hai hàng thứ/ngày, ngày chỉ DD; cột tổ chức rộng và ghim đúng. Thêm cột Công chuẩn từ số có thật, giữ null khi không có quy tắc. Export có STT/Tổng/Công chuẩn. Không tự dựng thành phần thứ hai cho cặp1|0 khi thiếu bằng chứng nghiệp vụ.
4. **Tự động:** tìm kiếm lên header, bộ lọc thành menu nổi với control chung; count/trang/caret và Export/Import/Cài đặt cùng một hàng. Bảng hàng45px và cột theo Trial; giữ tạo nhiều người/hộp sửa584px, readonly identity, lịch và footer. Cả hai menu có thao tác thật, không nút tạo dư.
5. **Báo cáo mẫu:** bổ sung hai tab Bảng chấm công/Chi tiết bảng chấm công theo Trial. Chi tiết đọc thông tin mẫu, công thức, công chuẩn, roster hiện được xem; không đọc options quản trị hay mở rộng scope. Trường tách dòng chưa có cấu hình nên chỉ hiện dấu—, không tuyên bố đã hỗ trợ tách dòng. Kỳ và tìm kiếm giữ mẫu/tab. Bảng ngày và XLSX giữ các số/công thức đã có; không tạo nút Chốt/Import/Tính toán khi chưa có luồng tương ứng riêng theo mẫu.

## Safari QA

Môi trường riêng web3150/API4150, DB clone `helios_at38_qa_20261209`, Redis11.

- Tìm `giao diện` từ header danh sách trả1mẫu và giữstatus=active. Chuột phải→Sửa mở đúng URL/name; nháp đã hủy.
- Form100% so trực tiếp với Trial. Từ khóa mở/đóng không đổi trạng thái section; section Công thức thu gọn được. 150% giữ footer, bảng tự cuộn ngang. Zoom đã khôi phục100%.
- Bản sao nháp riêng: bỏ HL-002 khỏi roster, thay HL-001 bằng Nguyễn Hải Anh; mã HL-002/phòng HCNS/vị trí HR Executive cập nhật đồng thời. Hủy, danh sách vẫn2mẫu. Không submit mẫu mới.
- Bộ chọn tháng mặc định trong form: mở qua input/lịch, Escape khi input có focus đóng popup và trả focus đúng. Chế độ compact Công ăn: grid tháng12 mở, chọn12giữ đúngmẫu; Xem theo mở danh sách thật, Escape đóng; ba tab fixture04/12 vẫn1/0/1.150% cuộn tới cuối bảng, cột nhân sự/tiêu đề không bị đè.
- Tự động: bộ lọc chọn Phòng Phát triển sản phẩm, GET gửi departmentId=org-helios-product và trả1bản ghi. Import hiện Chọn file Excel/Tải file mẫu. Chuột phải→Sửa: readonly code/name, Escape chỉ đóng lịch, Hủy giữ rule. Không thay quy tắc tự động.
- Báo cáo mẫu: mở cả2tab, thông tin/công thức/công chuẩn/roster từ template thật; chọn tháng12 trong tab chi tiết giữtab=detail. Grid vẫn có0.5công ở fixture04/12. Thao tác chỉ đọc/hủy; không ghi công/lương production.

## Phạm vi ảnh hưởng và kiểm tra

GitNexus trước chỉnh: template/list/formula/standard/roster LOW1caller/2flows; report LOW1caller/1flow; auto LOW1caller/1flow; export LOW2callers/2flows. Route page có0caller vì Next entrypoint, đã kiểm bằng source. FormMonthPicker CRITICAL6callers/13flows đã cảnh báo trước: thêm propcompact mặc địnhfalse, giữ nhánh input cũ và hồi quy cả2chế độ.

Typecheck web,33UIpolicy, strict feature audit và webpack production build đạt. ESLint toàn repo0lỗi/81warning cũ. GitNexus staged và compare origin/main: CRITICAL24tệp/79symbol/53flow, đủ kết quả không partial/truncated; đã cảnh báo, rà danh sách nguồn và các luồng gián tiếp auth/ca/lương qua component chung. Chỉ sửa web và docs, không tệp API/engine. Chưa xác nhận production của lượt sửa10/12 tại mốc lập báo cáo.

## Hậu kiểm focus bằng chuột Safari

Sau commit bbbd93d, thao tác chuột thật vào nút lịch rồi Escape tái hiện popup không đóng vì Safari không tự focus button. Bổ sung focus rõ ràng tại hai trigger (input mặc định và nút compact). Đã kiểm bằng tọa độ chuột: focus đến trigger, Escape đóng và trả đúng input/nút; cả hai chế độ đạt, không đổi tháng hoặc submit dữ liệu. GitNexus trước sửa: CRITICAL8caller/13flow đã nằm trong phạm vi component chung được cảnh báo. Chỉnh nốt vị trí hàng người xem và icon section theo Trial. Sau sửa, webpack/typecheck/33UIpolicy/audit strict/targetlint đều đạt.

## Hậu kiểm dismiss và tệp XLSX

Tiếp tục tái hiện Export không đóng khi click ngoài/Escape. Bổ sung hook riêng cho hai menu Export danh sách mẫu và Import tự động: click ngoài/Escape đóng, Escape trả focus summary, chọn thao tác cũng đóng. Safari đã kiểm cả3cách ở cả2menu. Tải thật và đọc độc lập ExcelJS: danh-sach-bang-cham-cong.xlsx có3hàng (header+2mẫu), mau-tu-dong-cham-cong.xlsx có1hàng/7header. Không upload hoặc ghi nghiệp vụ. Webpack/types/33UIpolicy/auditstrict/targetlint0warning đạt sau sửa; full lint0error81warningcũ. Detect cuốiCRITICAL4file10symbol21flow, đủ kết quả, đã cảnh báo/soát phạm vi web-only.

## Còn mở

Chưa tương đương toàn bộ Trial: đủ từ khóa/cột/công thức/range, tách dòng/làm tròn giờ chốt/OT, cặp công ăn, checkout theo vị trí, các thao tác vận hành/chốt mẫu và GUI mọi vai trò. Không dùng việc sửa bố cục để đóng các item nghiệp vụ này.

## Kiểm tra hồi quy API ngày10/12

Chạy lại với CI và múi giờ Asia/Ho_Chi_Minh: 125 bộ/1.005 unit test và 17 bộ/107 e2e test đều đạt. Việc đổi ngày từ09/12 sang10/12 không gây lỗi trong bộ kiểm thử hiện có. Không sửa nguồn API.

Hậu kiểm Office Safari09:37: đăng nhập Admin bằng tài khoản đã lưu, mở danh sách0mẫu; vẫn thấy tìm kiếm dưới tab và nút Thêm mới của bản cũ. Public login không cache, BuildID `rwKL7QgG4IsmlCO-zB1P6`; health DB/Redis/worker đều up. Chưa xác nhận bản9efae47 trên production tại thời điểm này.

## Production ngày10/12 — đã phát hành, đang hậu kiểm

DEPLOY_OK **09:52:48 +07**, SHA `9efae470e049d59110bc4cd03955527b19b74bc1`. Đọc trực tiếp revision trong cả API/web/worker đều khớp. Lint VPS0lỗi/81cảnh báo. BuildID `xt-9HXKSgeVCp0-HpMWuL`, health09:58 DB/Redis/worker up. Phiên SSH người dùng đã mở trong terminal IDE, không đổi xác thực aaPanel hoặc SSH.

Đã thấy trực tiếp Tự động trên Office: header search, toolstrip và empty state mới, menu Import mở hai tác vụ. Hậu kiểm thao tác còn đang chốt vì Safari bị chuyển trang trong lúc kiểm; đã hỏi giữ cửa sổ3–5phút. Không xem việc marker/health khớp là thay thế cho QA giao diện; không ghi nghiệp vụ production.
