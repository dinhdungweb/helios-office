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

319 unit (18 suites) về requests/attendance requests/approval engine/leave/attendance engine; 9 e2e phạm vi dữ liệu; typecheck API/web, build API và audit features strict đạt. Lint các file thay đổi: 0 lỗi, 8 cảnh báo hook có sẵn. Build web webpack cuối đạt. Production đã triển khai và kiểm chứng bằng Safari như ghi dưới đây.

GitNexus upstream impact đã chạy trước các sửa symbol; đã cảnh báo HIGH/CRITICAL cho engine/shared controls/launcher và chi tiết. CLI dùng do không có GitNexus MCP trong phiên. Index không có FTS và có giới hạn flow: không coi thiếu cạnh là không có ảnh hưởng. detect_changes staged/compare main đã chạy trước commit: staged 93 file/156 process (critical do controls dùng chung); compare main gồm 570 file/752 process, bao gồm nền release chưa có trên main. Đã kiểm tra danh sách file staged đúng phạm vi request/controls và docs.

## Giới hạn nghiệp vụ cần phân biệt với giao diện

- App có một ca chính/ngày. Đổi nhiều ngày áp dụng đổi trực tiếp ca của chính mình; hoán đổi hai ngày/đồng nghiệp vẫn một cặp mỗi đơn. Checkin/out một ngày, tối đa một giờ vào/một giờ ra. Không biến thao tác thêm dòng thành nhiều đơn ngầm.
- Hạn mức, chế độ, lý do và trường tùy biến phụ thuộc cấu hình Helios; không sao dữ liệu nhân sự/config riêng của Trial. Danh mục chưa có sẵn cho phép nhập giá trị và lưu thật. Khoản phạt checkin tự động chưa có trong Helios nên không hiển thị giả là “Có”.
- Ngày thôi việc = ngày sau ngày làm cuối; giữ guard không hồi tố trước ngày hiện tại. Do đó mặc định sớm nhất có thể khác Trial.
- Đối tượng liên quan hiện là các đơn của người lập được phép đọc (LV-32); không giả lập CRM/dự án. Cloud hiện là các tệp đơn được tài khoản phép đọc (LV-30), chưa phải kho tài liệu riêng.
- Trường cấu hình Trial và panel 1AI không được dựng giả. Đề xuất không nằm trong mười mẫu chọn đơn Trial; chỉ dùng cùng controls/spacing của Helios.

## Production

Code commit `0d5c061` đã push `fix/LV-03-employee-request-ui` và triển khai lúc 11:46 ngày 05/12/2026 (UTC+7). Source VPS cập nhật tại chỗ trong `releases/au05-4bf5823`, không clone thêm. Migration work_regime, build API/web đạt; health database/Redis/worker up. Script `deploy-lv03-0d5c061.sh`, log `lv03-0d5c061-build.log`; giữ DB backup `before-lv03-0d5c061.dump` (500K, quyền 600). Các lần build lỗi ref/quyền đã khôi phục dịch vụ cũ trước khi sửa và chạy lại thành công.

Safari production bằng `browserqfl` / QA First Login Browser:

- Base `/user/requests` mặc định hộp cá nhân, tab “Đơn từ của bạn” đứng đầu và active; sidebar cũng về `?box=mine`. Không có link cài đặt admin. Hộp được giao duyệt riêng có 0 đơn, không phải quyền quản trị.
- Menu tạo nhanh đủ 10 mẫu + đề xuất, không có tạo hộ với nhân viên này. Đã mở và xem thực tế đủ 10 mẫu và đề xuất trên web sau triển khai; đối chiếu trường, bố cục, mô tả, đính kèm hai nút trong khung, mục liên quan, footer. Công tác đã cuộn xuống kiểm tra phần cuối.
- Mẫu làm theo chế độ báo chưa có lý do được cấu hình, nút gửi tắt; chưa thay cấu hình nghiệp vụ công ty để tạo dữ liệu giả.
- Lưu **GT-2026-000001** bằng UI lúc 11:57, id `bfcaa4e3-fdca-4544-8c4c-4fca9c5d9ba5`: chọn 08:00 bằng popup giờ chung, thêm giờ ra 17:00, nhập lý do và mô tả khác nhau, bấm LƯU NHÁP. Chi tiết hiển thị đúng `QA-FIRST-0512`, tên QA First Login Browser, Phòng HCNS, trạng thái Nháp và cả hai giờ. Mở Sửa giữ đủ hai dòng/ngày/lý do/mô tả. Bấm sidebar về danh sách cá nhân có đúng đơn này. Không gửi duyệt, không gửi email, không đổi mật khẩu hoặc quyền tài khoản.
- Responsive ~1810/830/570px đã kiểm tra trên bản local; production lượt này kiểm tra màn hình lớn. Chưa nghiệm thu gửi/duyệt tất cả loại bằng tài khoản production này; phần engine được kiểm thử tự động và giới hạn nghiệp vụ nêu trên vẫn áp dụng.

Sau kiểm chứng đã dọn riêng build dự phòng tái tạo được `rollback-lv03-0d5c061` (757MB) và thư mục cache `resume-lv03-0d5c061` (4KB). Giữ source đang chạy, một source dự phòng cũ, storage và DB dumps. Health vẫn up; ổ trống **9,3GB, dùng 86%** lúc 11:58.

## Mở lại nghiệm thu điểm vào cá nhân sau phản hồi

Bản sửa 0d5c061 đã xác nhận hộp mine và dữ liệu chủ đơn, nhưng chưa đạt yêu cầu giữ khu cá nhân. Kiểm tra thêm live Trial bằng phiên Lê Việt Thắng / Tổng Giám đốc cho thấy: từ `/user` bấm Đơn từ → `/user?customMenu=approval-approval`, vẫn giữ thanh bên Trang chủ/Hồ sơ/Công/Đơn từ/Lương. Dấu + → Đơn từ → Xin nghỉ chuyển sang `/apps/approval-leave-leave/add` dùng thanh bên phân hệ; HỦY BỎ quay lại trang cá nhân. Chưa có phiên nhân viên thường để xác nhận số hộp/quyền/điểm vào với vai trò yêu cầu. Đã hỏi người dùng mở phiên đó; không dùng quan sát admin thay bằng chứng nhân viên. Chưa sửa hoặc deploy thêm code.

Nguyên nhân trong code: điểm vào cá nhân `UserRequests` redirect sang route dùng chung; `UserFrame` luôn dùng ModuleSidebar khi activeModule=requests nên mất thanh bên cá nhân ngay ở danh sách. Cần giữ ngữ cảnh cá nhân cho danh sách cùng các đường quay lại; việc form có chuyển khu riêng phải theo phiên nhân viên thực tế.

## Xác minh chỉ đọc trên SRG bằng tài khoản nhân viên

Người dùng cung cấp phiên Chrome tại `srg.1office.vn` và yêu cầu không tạo/sửa bất kỳ dữ liệu nào. Đã thực hiện đúng phạm vi chỉ xem:

- Trang chủ cá nhân → sidebar Đơn từ: `/user?customMenu=approval-approval`, giữ sidebar cá nhân (Trang chủ/Công/Lương/Đơn từ/Hồ sơ/Vay). Tài khoản hiển thị chức vụ Nhân viên Fulltime.
- Danh sách có một tab Tất cả (59), không có các hộp duyệt như phiên Tổng Giám đốc trên Trial. Các dòng đang xem thuộc hồ sơ đăng nhập; không kết luận quyền API từ việc chỉ xem danh sách.
- Bấm liên kết Loại đơn chỉ lọc danh sách; vẫn giữ khung cá nhân dù URL chuyển sang route list của app. Mở chi tiết bằng tên nhân sự → Chi tiết/Quy trình duyệt vẫn giữ sidebar cá nhân. Query customMenu giữ ngữ cảnh trang cá nhân. Sidebar Đơn từ quay về danh sách cá nhân. Không mở Sửa hoặc dùng các tác vụ xử lý đơn.
- Launcher HRM → Đơn từ mở `/apps/approval`, có sidebar Dashboard/Đơn từ riêng, vẫn chỉ có 59 đơn trong danh sách tài khoản này. Vì vậy phân hệ và quyền quản trị phải phân biệt; lỗi Helios hiện tại là gộp điểm vào và mất khung cá nhân.
- Nút Cài đặt xuất hiện trên SRG nhưng không mở để suy diễn quyền. Dấu + không mở menu trong lượt điều khiển; chưa quan sát được luồng form tạo bằng phiên nhân viên này, không dùng luồng form của admin làm bằng chứng thay thế.
- Không nhập nội dung, tạo/lưu/gửi/duyệt/sửa đơn, đổi quyền, tải file hoặc sửa cấu hình. Cuối lượt quay về danh sách cá nhân, số đếm vẫn 59. Không sửa code hoặc triển khai trong lượt chỉ xem này.

## Bản sửa ngữ cảnh cá nhân sau đối chiếu SRG

- `/user?customMenu=approval-approval` render danh sách chung trong khung cá nhân, không redirect sang phân hệ. Hai alias user-board-requests/user-board-request vẫn hoạt động. Personal luôn truy vấn box=mine kể cả URL có box khác, một tab Tất cả; không suy quyền từ nhãn Tất cả. Launcher HRM giữ `/user/requests` với các hộp theo quyền hiện có.
- Context điều hướng giữ bộ lọc/năm/kiểu xem qua chi tiết, tab workflow, sửa, lưu, hủy, đối tượng liên quan và liên kết 10 mẫu + đề xuất. Back URL chỉ nhận route danh sách nội bộ và whitelist tham số. Làm mới cả danh sách cá nhân sau mutation. Không sửa backend, schema, nhóm hay quyền.
- Safari local `127.0.0.1:3206` / Khang: thấy một tab Tất cả (16) và sidebar cá nhân; lọc mã DC-2026-000049 còn một bản ghi, mở chi tiết/quy trình/Sửa giữ sidebar và bộ lọc. Bấm LƯU NHÁP trên bản nháp thử có sẵn (không đổi nội dung, không gửi duyệt), chuyển về chi tiết đúng ngữ cảnh; Đóng về danh sách giữ mã tìm kiếm. Tạo nhanh → Đơn từ: 10 mẫu + đề xuất đều có back cá nhân; mở nghỉ rồi HỦY BỎ về cùng bộ lọc, không tạo đơn. Xem launcher và mở route phân hệ đã quan sát: sidebar riêng và hai hộp theo quyền vẫn còn.
- Đăng nhập local ban đầu bị Next Fast Refresh tải lại khi biên dịch route lạnh; lần đăng nhập sau khi biên dịch ổn định thành công. Không sửa cơ chế xác thực hoặc đổi mật khẩu. Phiên browserqfl production vẫn giữ.
- 5 bài kiểm thử URL chạy source thật (giữ bộ lọc, chi tiết/sửa/quay lại, đủ 11 slug, tách module, chặn URL ngoài/phân hệ khác) đạt; typecheck và lint thay đổi 0 lỗi/5 cảnh báo có sẵn. Build cuối/audit strict/GitNexus detect và triển khai đều đã hoàn tất như ghi dưới. Chưa sửa dữ liệu SRG.

### Triển khai bản ngữ cảnh 2ee3ea8

Code đã push nhánh fix/LV-03-employee-request-ui; GitNexus detect staged 19 file/44 symbol/75 process (CRITICAL do khung/shared controls), compare main 572 file/580 process bao gồm nền release. Đã soát đúng phạm vi web/điều hướng/docs/test. 5 URL test, web typecheck/build webpack, lint 0 lỗi/5 cảnh báo cũ; audit strict 0 route ngoài backlog, exit 0.

Deploy tại source VPS hiện tại lúc **12:50:05 ngày 05/12/2026 (UTC+7)**, không clone source và không migration/restart API. Web build biên dịch 109s, TypeScript 58s, sinh static đủ 103 trang, web container chạy; health database/Redis/worker up và login HTTP 200. Script deploy-lv-personal-2ee3ea8.sh, log lv-personal-2ee3ea8-build.log, marker lv-personal-2ee3ea8.done. Giữ rollback-lv-personal-2ee3ea8/web-next tới khi nghiệm thu UI; ổ còn **8,5GB, dùng 88%** khi giữ backup build. Source dự phòng cũ/DB dump/storage vẫn giữ.

Safari riêng tư UUID 8D01EE3E-05AF-4EF9-BE03-A6F2F1550707 còn trang home cũ của browserqfl; tải lại sau deploy chuyển `/login?redirectTo=%2Fuser`. Phiên đã hết hạn, chưa kiểm chứng bản mới bằng browserqfl production. Đã hỏi người dùng tự đăng nhập lại bằng mật khẩu họ đặt; không đăng nhập admin thay, không reset mật khẩu, không tạo tài khoản khác. Kiểm thử Safari local nêu trên đã đạt. API4206/web3206 và tab local do agent mở đã dừng/đóng.

### Nghiệm thu Safari production sau đăng nhập lại — đạt

Người dùng báo đã đăng nhập; kiểm tra đúng Safari riêng tư browserqfl, hồ sơ QA First Login Browser / QA-FIRST-0512, trên code live 2ee3ea8:

1. Từ Trang chủ bấm sidebar Đơn từ → `/user?customMenu=approval-approval`, giữ sidebar cá nhân Công/Đơn từ/Hồ sơ, một tab Tất cả (1), đúng hồ sơ và bản nháp GT-2026-000001. Không hiện hộp duyệt tại điểm vào cá nhân.
2. Lọc GT-2026-000001 → mở chi tiết → tab Quy trình duyệt (đơn nháp chưa gửi) → mở Sửa: vẫn sidebar cá nhân, back giữ đủ mã tìm kiếm/năm/kiểu xem. Form giữ giờ vào 08:00/giờ ra 17:00. Không sửa dữ liệu; bấm HỦY BỎ về chi tiết, Đóng về đúng bộ lọc cá nhân.
3. Tạo nhanh → Đơn từ: đọc đủ 10 mẫu + đề xuất, tất cả href giữ back cá nhân. Mở form nghỉ trống, xem khung cá nhân và HỦY BỎ về đúng bộ lọc; không lưu hoặc gửi đơn.
4. Bảng chức năng → HRM/Đơn từ mở `/user/requests?box=mine` với sidebar phân hệ, hai hộp cá nhân (1)/được giao duyệt (0) riêng. Từ Trang chủ bấm Đơn từ lại trở về đúng khu cá nhân. Kết thúc để danh sách cá nhân không lọc cho người dùng.

Lượt nghiệm thu production này không tạo/lưu/gửi/duyệt đơn, không đổi mật khẩu/quyền và không tác động SRG. Luồng lưu đã thử trên Safari local bằng bản nháp thử, không nói đã lưu production ở bản sửa ngữ cảnh. Không suy ra việc có menu phân hệ là được cấp quyền quản trị.

Sau nghiệm thu đã dọn duy nhất `/opt/helios-office-test/rollback-lv-personal-2ee3ea8` (891MB build tái tạo được). Giữ source đang chạy, source dự phòng cũ, DB dumps và storage. Health sau dọn database/Redis/worker up, web `/login` HTTP200; ổ trống **9,3GB, dùng 86%** lúc 12:56. Không còn chờ đăng nhập hoặc việc triển khai cho bản sửa này.
