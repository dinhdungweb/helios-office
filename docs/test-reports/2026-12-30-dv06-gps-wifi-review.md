# Chấm công GPS và Wi‑Fi trên Helios so với 1Office

Ngày 30/12/2026 · DV-05, DV-06, DV-07, AT-13, AT-14, MB-04

## Kết quả sau khi sửa

**Đã xác minh phần web và API trong môi trường QA.** Trên production, đã đối chiếu bản sao PostgreSQL và gắn điểm GPS có sẵn (130 m) cho đúng ba ca đang hoạt động. So sánh toàn bộ cấu hình thiết bị trước và sau trùng khớp. Có ba mục kiểm toán `shift.update`. Không nhập mạng giả, không ghi lượt chấm cho nhân sự thật.

### Đối chiếu trên 1Office Trial

- Chrome HELIOSOFFICIAL, danh mục GPS và Wifi, hai cách mở menu dòng, tạo, sửa, nhân bản, trạng thái, lịch sử, xóa, nhập và lịch sử nhập. Tạo rồi mở lại GPS QADV3012G và Wifi QADV3012W trên phòng thử. Đã dọn điểm 162 và địa chỉ 21. Danh sách trở về 62 GPS và 1 Wifi.
- Cả hai trang nhập có tám trường dữ liệu trước các cột kiểm toán. Đối chiếu menu chọn trường và đính kèm hai tệp Excel giả trên Trial. Tệp nằm ở hàng riêng, gỡ tệp giữ nguyên trường đã chọn. Trial không tự ghép cột theo dòng tiêu đề. Chỉ chạy nhập và đọc kết quả trên Helios QA, không gửi lệnh nhập hàng loạt lên Trial.
- Cửa sổ 1920 × 791. Bảng 1000 px, tiêu đề 45 px, hàng 54 px. Sửa một điểm rộng 800 px. Tạo nhiều dòng GPS 1322 × 250 px và Wifi 1347 × 250 px, đầu 49 px, chân 53 px, ô nhập 48 px. Bảng thay đổi theo độ dài nội dung. Chưa đo mọi kích thước màn hình.
- Tài khoản thử 13155 với BASIC và sau đó với ENTERPRISE, gói cao nhất hiển thị 150.000 ₫. Nhóm 1439 chỉ được xem chấm công phòng ban. Ở phiên giới hạn, xem được công phòng ban và cá nhân. Hai danh sách, hai đường dẫn tạo, hai trang nhập và trang chính sách từ chối quyền. Đã trả tài khoản về nhóm BASIC ban đầu, khóa lại, xóa nhóm 1439 khi đã trống. Giá niêm yết không xác nhận số tiền thực thu.

### Phạm vi Helios QA

- Chrome cùng hồ sơ quản trị. Đã mở màn địa điểm, ca làm việc, nhập ca, cài đặt chấm công, nghỉ phép và nghỉ bù. Đã lưu GPS theo phòng, mở lại, sửa ghi chú, xem giá trị cũ và mới, kiểm tra điền sẵn khi nhân bản, đổi trạng thái, hủy xóa rồi xóa. Lưu một lần hai mạng gồm hai BSSID và hai dải IPv4, IPv6. Kiểm tra trang nhập và trạng thái chưa có tệp.
- Chrome chạy bản dựng phát hành ở localhost. Nhập Excel GPS dùng đủ tám cột, một dòng thành công và ba dòng bị từ chối (trùng mã, sai vĩ độ, công thức). Sau khi sửa thông báo tiếng Việt, nhập lại cùng tệp thành công 0/4 đúng dự kiến. Wi‑Fi nhập 2/3, mở lại lịch sử đúng hai dòng IP và BSSID cùng lỗi địa chỉ ở hàng 4.
- API thật trên bản sao độc lập, tài khoản Keycloak QA tạm. Nhân viên bị từ chối 11 yêu cầu quản trị, truy cập được thiết bị cá nhân. Quản lý hồ sơ chỉ đọc được mã, tên và ID GPS hoạt động. Với quyền quản lý thiết bị, xác minh danh mục, lịch sử, phạm vi và nhập bốn dòng gồm đúng một dòng hợp lệ. Đã gỡ định danh thử.
- API ghi một lượt vào web theo GPS và một lượt ra theo BSSID bằng dữ liệu giả. Bằng chứng Wi‑Fi của ứng dụng không được nhận qua web. Chặn ngoài bán kính kể cả khi sai số GPS lớn. Không cho đổi ngầm giữa GPS và Wifi. Miễn thiết bị GPS không miễn ảnh hoặc thiết bị Wifi.
- Kiểm thử ca chưa gắn điểm, điểm khác ca, kiểm tra đối tượng, vị trí trong hồ sơ khi bật chấm không ca, đơn làm thêm được duyệt đúng giờ và qua đêm. Đơn không chỉ định điểm không tự cấp quyền sử dụng mọi địa điểm.
- Đã chạy 2.973 kiểm thử API, 164 kiểm thử tích hợp, 253 kiểm thử giao diện và 3 kiểm thử riêng cho Excel. Kiểm tra kiểu, dựng web, API và audit chức năng. Không có lỗi lint, có 83 cảnh báo trong dự án.

### Hậu kiểm ngày 30/12

- Chrome QA ghép thủ công các cột A đến H, gỡ và chọn lại tệp. GPS nhận 1/4 dòng và Wifi nhận 2/3 dòng, lịch sử từng tệp khớp. Ba điểm được tạo ở trạng thái tạm dừng. Đã dọn cơ sở dữ liệu thử.
- Production `322aff3` áp dụng đúng migration và giữ cả 10 công tắc. Trang cá nhân có GPS cùng hai nút vào, ra. Chưa có địa chỉ Wifi nên phương thức đó chưa hiển thị trên trang cá nhân.
- Phát hiện menu nổi Loại địa chỉ và Phòng ban bị dịch theo cửa sổ khi mở bản production. Đã bỏ phép dịch CSS, thử bấm IP và chọn phạm vi trong thành phần thực với dữ liệu giả ở 390, 768 và 1920 px. Ở 1920 px đã thử cả tạo và sửa hai loại. Menu loại địa chỉ cao 110 px, mỗi hàng 38 px như trên Trial.

### Giới hạn cần kiểm chứng ngoài thực địa

1. Production chưa có IP hoặc BSSID được xác nhận. Trước khi sử dụng Wifi cần thêm địa chỉ thật và gắn vào các ca liên quan. Trình duyệt lấy IP và GPS khi được cho phép. Đọc BSSID tự động từ điện thoại như ứng dụng Trial cần ứng dụng có quyền hệ điều hành. Helios web hỗ trợ nhập BSSID thủ công.
2. Chưa đo trên điện thoại thật ở trong và ngoài bán kính, kết nối đúng và sai mạng, chụp ảnh và mất quyền vị trí. Các phép thử phương thức, ranh giới và giờ làm thêm ở trên dùng vị trí và thời gian mô phỏng.

## Hiện trạng trước khi sửa

### Khảo sát ban đầu

Mở Google Chrome cùng hồ sơ HELIOSOFFICIAL. Đọc cấu hình, mở biểu mẫu và menu, không bấm chấm công, không tải ảnh, không lưu. Đối chiếu cơ sở dữ liệu bằng giao dịch chỉ đọc. Mã lúc kiểm tra là `49817d6`. Đã xác nhận nội dung bốn tệp xử lý chấm công, kiểm tra địa điểm, gửi dữ liệu từ web và quản lý điểm khớp với mã trên máy chủ.

| Màn hình | 1Office Trial | Helios production |
|---|---|---|
| [Cài đặt chấm công Trial](https://trial.1office.vn/settings/timekeep-attendance-settings-general_setting) và [Helios](https://office.sunrockgroup.vn/user/attendance/settings/timekeeping) | Bật cả hai phương thức. Cho phép chấm khi chưa có ca hoặc đơn làm thêm ở cả hai. GPS yêu cầu xác thực và có danh sách miễn theo nhân viên hoặc phòng ban. | Bật cả hai phương thức. Các tùy chọn chấm khi không có ca, bắt buộc xác thực, yêu cầu ảnh và kiểm tra đối tượng đều tắt ở cả hai. Không thấy danh sách miễn GPS. |
| [GPS Trial](https://trial.1office.vn/settings/timekeep-attendance-settings-gps_wifi_setting?name=personnel_gps_locations) và [danh mục Helios](https://office.sunrockgroup.vn/user/attendance/settings/locations) | Danh sách GPS riêng. Biểu mẫu có mã, tên, đối tượng áp dụng, tọa độ, bán kính và ghi chú. | Có một điểm GPS hoạt động, bán kính 130 m. Có bản đồ, tọa độ và nơi làm việc. Thiếu chọn đối tượng theo điểm. |
| [Wi‑Fi Trial](https://trial.1office.vn/settings/timekeep-attendance-settings-gps_wifi_setting?name=personnel_wifi_settings) | Chọn loại IP hoặc BSSID, có mã địa chỉ, tên mạng, địa điểm, địa chỉ, phòng ban và nút yêu cầu app lấy thông tin. | Tách thành kiểu Wi‑Fi và kiểu IP trong danh mục chung. Có nhập SSID/BSSID hoặc dải IP. Chưa có bản ghi nào thuộc hai kiểu này. Chưa thấy lấy Wi‑Fi từ điện thoại hay gán phòng ban cho từng mạng. |
| Thao tác quản lý | Cả hai danh sách có Import, Export và menu chuột phải gồm sửa, trạng thái, xóa, nhân bản, lịch sử hoạt động. | Có thêm, sửa, bật tắt, xóa và nhật ký phía máy chủ. Chưa thấy nhập, xuất, nhân bản và xem lịch sử ngay tại dòng. |
| [Ca Trial](https://trial.1office.vn/settings/timekeep-attendance-settings-shift) và [ca Helios](https://office.sunrockgroup.vn/user/attendance/settings/shifts) | Có hai trường để gắn điểm GPS và Wi‑Fi. | Có cả hai trường. Cả 3 ca đang hoạt động đều chưa gắn địa điểm. |
| [Cá nhân Helios](https://office.sunrockgroup.vn/user/attendance) | [Hướng dẫn Wi‑Fi trong Trial](https://trial.1office.vn/support-faq-faq/view?ID=1297&module=timekeep) mô tả chọn phương thức Wi‑Fi trên ứng dụng và xem kết quả. | Có nút vào và ra. Giao diện gợi ý GPS hoặc mạng văn phòng dù chưa có mạng hợp lệ. Web gửi tọa độ và IP, không gửi tên mạng hoặc BSSID. API nhận được SSID và BSSID từ ứng dụng tương thích. Chưa thấy lượt chấm có nguồn web hoặc app trong bảng nhật ký gốc tại thời điểm đọc. |

Các giá trị công tắc của hai công ty có thể khác theo chủ trương. Không tự sao chép cấu hình của Trial. Danh sách thiết bị đăng ký không đồng nghĩa với số lần chấm thành công.

### Các khác biệt ban đầu

1. **Điểm thuộc ca.** Theo lời giải thích trên Trial, điểm phải thuộc ca ngay cả khi tắt kiểm tra đối tượng. Khi bật, địa điểm còn phải áp dụng cho đúng nhân viên hoặc phòng ban. Helios chỉ lọc danh sách điểm theo ca khi bật công tắc và kiểm tra đối tượng của ca. Dữ liệu điểm chưa có danh sách đối tượng riêng. Nếu bật kiểm tra ngay khi ca chưa gắn điểm, nhân viên có thể bị chặn. Cần gắn điểm và kiểm tra theo ca trước khi siết quy tắc.
2. **Không có ca và làm thêm.** Trial mô tả nguồn vị trí GPS khi không có ca là hồ sơ nhân sự. Helios chưa đọc danh sách này khi nhận lượt chấm. Màn tạo hồ sơ chỉ có lựa chọn mặc định, màn sửa dùng nơi làm việc và luồng nhập hồ sơ tra danh mục điểm. Đơn làm thêm lưu được điểm nhưng luồng chấm chưa tra đơn đã duyệt. Bộ chọn trên giao diện ca gom IP vào Wi‑Fi, còn nhập ca và chọn điểm làm thêm chỉ lấy loại Wi‑Fi ở mục này.
3. **Bán kính.** [Hướng dẫn GPS của 1Office](https://1office.vn/support_feature/huong-dan-cai-dat-quan-ly-cham-cong-2) mô tả chặn ngoài bán kính. Helios cộng sai số định vị tối đa 100 m. Chưa đo sai số tại biên trên app Trial. Cần thống nhất quy tắc trước khi thay đổi cách tính.
4. **Phương thức và quyền.** Helios chọn GPS trước khi xét IP. Khi GPS khớp nhưng cần ảnh, web yêu cầu ảnh kể cả khi IP cũng khớp và quy tắc IP không cần ảnh. API quản lý địa điểm và duyệt thiết bị dùng `attendance.device.manage`. Lượt chấm gắn nhân sự của tài khoản đăng nhập. Đã kiểm tra mã và các kiểm thử liên quan. Chưa đăng nhập vai trò hạn chế ở cả hai hệ thống trong đợt này.

### Các phép thử trước khi sửa

Chạy 7 bộ kiểm thử, **54/54 đạt**. Các bộ kiểm thử kiểm tra chính sách hiện có, thiết bị, ảnh, địa điểm, chọn địa điểm làm thêm, nhập ca, chi tiết tính công và bảng tính. Việc chúng đạt chưa chứng minh các quy tắc giống Trial.

```sh
npm run test -w apps/api -- 'attendance-check-in|attendance-locations|device-auth|overtime-locations|attendance-template-detail|calculation-workbook|shift-import'
```

Bảng dưới là các tình huống bổ sung chạy bằng mã xử lý thực tế của Helios với dữ liệu và các hàm ghi, tính lại được mô phỏng trong bộ nhớ. Không có lần ghi nào vào hệ thống thật.

| Điều kiện giả lập | Kết quả của Helios |
|---|---|
| Ca có GPS A, chấm tại A | Nhận |
| Ca chỉ có GPS A, chấm tại B | Tắt kiểm tra đối tượng thì nhận, bật thì từ chối |
| Ca chưa gắn điểm, chấm đúng một điểm đang hoạt động | Tắt kiểm tra đối tượng thì nhận, bật thì từ chối |
| Wi‑Fi không thuộc ca | Tắt kiểm tra đối tượng thì nhận, bật thì từ chối |
| Wi‑Fi đúng ca, đúng bộ phát, bật kiểm tra | Nhận |
| Chỉ có đơn làm thêm đã duyệt, tắt chấm khi không có ca | Báo thiếu ca. Không có truy vấn đơn làm thêm trong lần chấm |
| Không có ca, cho phép chấm, hồ sơ gắn GPS A | Nhận cả A lẫn B |
| Cùng lúc khớp GPS yêu cầu ảnh và IP không cần ảnh | Yêu cầu ảnh. Nếu chỉ có dữ liệu IP thì nhận |
| Điểm bán kính 130 m, vị trí có sai số bằng 0 | 129 m nhận, 131 m từ chối |
| Điểm bán kính 130 m, sai số 30 m | 150 m nhận |
| Điểm bán kính 130 m, sai số lớn hơn 100 m | 229 m nhận, 231 m từ chối |

Đối chiếu mã tại [xử lý chấm công](../../apps/api/src/modules/attendance/attendance-check-in.service.ts), [kiểm tra bán kính và mạng](../../apps/api/src/modules/attendance/engine/location-check.ts), [gửi dữ liệu từ trình duyệt](../../apps/web/lib/my-device-actions.ts), [chọn điểm cho đơn làm thêm](../../apps/api/src/modules/attendance-requests/overtime-locations.ts) và [dữ liệu điểm](../../apps/api/prisma/schema.prisma).
