# AU-05, AU-07, AU-14 và AU-15 · Kích hoạt và đặt lại mật khẩu HOffice

HOFF yêu cầu Keycloak thực hiện `UPDATE_PASSWORD` qua `execute-actions-email`. Giao diện `hoffice` dùng đường dẫn xác nhận, biểu mẫu, chính sách mật khẩu, phiên và mã dùng một lần của Keycloak. Tên realm vẫn có trong URL kỹ thuật. Nội dung trang và thư không in tên realm. Mẫu mặc định tiếng Việt nằm trong gói `en` vì realm đang tắt chọn ngôn ngữ. Không đổi ngôn ngữ toàn hệ thống.

API đánh dấu lời mời AU-05, kích hoạt theo lịch và gửi lại AU-07 bằng header nội bộ `X-Helios-Mail-Purpose: activation` trên yêu cầu quản trị gửi thư. Phần mở rộng `hoffice-email.jar` chỉ dùng mẫu `activation.ftl` khi có dấu này, theme email là `hoffice` và yêu cầu duy nhất là `UPDATE_PASSWORD`. Tên đăng nhập lấy từ tài khoản Keycloak, địa chỉ đăng nhập từ `HOFFICE_EMAIL_LOGIN_URL` cố định. Không lưu dấu lên người dùng và không gửi mật khẩu. AU-14, AU-15 và các thư khác đi theo xử lý mặc định của Keycloak.

Trang thông báo chuyển tới đường dẫn đăng nhập đã cấu hình sau 3 giây khi Keycloak báo thành công. Các liên kết khác đã cấu hình đích riêng giữ nút trở về ứng dụng. Khi đổi đích HOFF, đặt `HOFFICE_LOGIN_URL` bằng URL đăng nhập cố định từ cấu hình tin cậy, không kèm dấu gạch chéo cuối, tham số hoặc fragment. Trên production dùng `/login` vì Nginx chuyển `/resources/` và `/realms/helios-office/` sang Keycloak trên cùng tên miền. Để trống `ACCOUNT_INVITE_REDIRECT_URI` như cấu hình hiện tại hoặc đặt trùng đích đăng nhập.

## Kiểm thử

Từ gốc dự án sau `npm ci`, chạy lệnh dưới đây trên Docker Desktop có sẵn image `quay.io/keycloak/keycloak:26.6.2`. Bài thử biên dịch trực tiếp với các thư viện trong image, dựng container riêng, dùng SMTP nội bộ trên loopback qua `host.docker.internal`, tài khoản giả và dữ liệu tạm. Bài thử kiểm tra cả hai tiêu đề, nội dung HTML và văn bản, liên kết hết hạn, thiết lập mật khẩu và đăng nhập lại. Không cần thông tin đăng nhập thật.

```sh
python3 infra/keycloak/test_theme.py -v
```

## Đóng gói và phát hành

CORE-31 chỉ chuyển web, API và worker. Phải cài gói Keycloak riêng trước khi chuyển API. API cũ vẫn dùng thư cũ cho đến khi chuyển bản. Nếu chỉ cập nhật API, Keycloak cũ sẽ bỏ qua dấu kích hoạt. Dùng thư mục riêng cho từng phiên bản, bên ngoài các thư mục release bị dọn tự động. Từ bản mã nguồn đã kiểm tra có `node_modules`, tạo gói dưới quyền người dùng build. Không thực thi mã từ nhánh chưa kiểm tra bằng root.

```sh
python3 infra/keycloak/build_theme.py /path/to/versioned-output
python3 infra/keycloak/build_provider.py /path/to/versioned-output
export HOFFICE_THEME_DIR=/path/to/versioned-output/hoffice
export HOFFICE_LOGIN_URL=/login
export HOFFICE_EMAIL_LOGIN_URL=https://office.sunrockgroup.vn/login
```

1. Kiểm tra bản sao lưu, realm, giá trị cũ của `loginTheme` và `emailTheme`, cấu hình proxy và lưu trữ PostgreSQL của Keycloak. Tránh tạo lại container dev H2 nếu chưa lưu dữ liệu. Thư mục gói phải cho phép UID Keycloak đọc và chỉ quản trị triển khai có quyền ghi.
2. Ghép `compose.theme.yaml` với Compose hiện tại, giữ cùng project, env và các volume. Duy trì cả hai mount chỉ đọc, thư mục phiên bản và `KC_SPI_EMAIL_TEMPLATE__PROVIDER=hoffice` trong cấu hình vận hành cho các lần tạo lại container sau. JAR được biên dịch cho Keycloak 26.6.2. Khi nâng bản, đổi image của trình biên dịch và chạy lại bài thử trước khi cài. Chỉ tạo lại dịch vụ Keycloak trong cửa sổ bảo trì, kiểm tra URL discovery trước khi bật giao diện. Ví dụ khi đứng tại thư mục dự án trên VPS và đã lưu overlay ngay cạnh compose.yaml.

```sh
docker compose --env-file infra.env -f compose.yaml -f compose.theme.yaml config --quiet
docker compose --env-file infra.env -f compose.yaml -f compose.theme.yaml up -d --no-deps --pull never keycloak
```

3. Trong Admin Console, mở realm `helios-office` → Realm settings → Themes. Chọn `hoffice` cho Login theme và Email theme rồi lưu. Giữ nguyên Account theme, Admin theme và realm master. Nếu vận hành bằng kcadm đã đăng nhập, lệnh tương đương là `kcadm.sh update realms/helios-office --no-merge -s loginTheme=hoffice -s emailTheme=hoffice`. Kiểm tra lại hai giá trị sau khi lưu.
4. Thử bằng hộp thư QA đã được phép, kiểm tra thư HTML và văn bản, xác nhận, nhập lại sai, đổi thành công, tự về trang đăng nhập, mở lại liên kết và thử liên kết hết hạn. Không ghi URL có mã vào nhật ký hoặc báo cáo.

Khi cần hoàn tác, khôi phục hai lựa chọn theme trước khi tháo mount. Nếu đang cập nhật từ phiên bản trước, khôi phục file Compose đã sao lưu gồm các mount và cấu hình provider cũ, rồi tạo lại riêng Keycloak. Không cần chỉnh bảng dữ liệu hoặc chạy lại seed.
