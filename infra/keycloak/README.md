# AU-14 và AU-15 · Đặt lại mật khẩu HOffice

HOFF yêu cầu Keycloak thực hiện `UPDATE_PASSWORD` qua `execute-actions-email`. Giao diện `hoffice` dùng đường dẫn xác nhận, biểu mẫu, chính sách mật khẩu, phiên và mã dùng một lần của Keycloak. Tên realm vẫn có trong URL kỹ thuật. Nội dung trang và thư không in tên realm. Mẫu mặc định tiếng Việt nằm trong gói `en` vì realm đang tắt chọn ngôn ngữ. Không đổi ngôn ngữ toàn hệ thống.

Các lời mời tài khoản dùng chung `UPDATE_PASSWORD` cũng dùng thư mới. Trang thông báo chuyển tới đường dẫn đăng nhập đã cấu hình sau 3 giây khi Keycloak báo thành công. Các liên kết khác đã cấu hình đích riêng giữ nút trở về ứng dụng. Khi đổi đích HOFF, đặt `HOFFICE_LOGIN_URL` bằng URL đăng nhập cố định từ cấu hình tin cậy, không kèm dấu gạch chéo cuối, tham số hoặc fragment. Trên production dùng `/login` vì Nginx chuyển `/resources/` và `/realms/helios-office/` sang Keycloak trên cùng tên miền. Để trống `ACCOUNT_INVITE_REDIRECT_URI` như cấu hình hiện tại hoặc đặt trùng đích đăng nhập.

## Kiểm thử

Từ gốc dự án sau `npm ci`, chạy lệnh dưới đây trên Docker Desktop có sẵn image `quay.io/keycloak/keycloak:26.6.2`. Bài thử dựng container riêng, dùng SMTP nội bộ trên loopback qua `host.docker.internal`, tài khoản giả và dữ liệu tạm. Không cần thông tin đăng nhập thật.

```sh
python3 infra/keycloak/test_theme.py -v
```

## Đóng gói và phát hành

Bộ deploy CORE-31 kiểm tra việc đóng gói, không thay thế Keycloak. Dùng thư mục riêng cho từng phiên bản, bên ngoài các thư mục release bị dọn tự động. Từ bản mã nguồn đã kiểm tra có `node_modules`, tạo gói dưới quyền người dùng build. Không thực thi mã từ nhánh chưa kiểm tra bằng root.

```sh
python3 infra/keycloak/build_theme.py /path/to/versioned-output
export HOFFICE_THEME_DIR=/path/to/versioned-output/hoffice
export HOFFICE_LOGIN_URL=/login
```

1. Kiểm tra bản sao lưu, realm, giá trị cũ của `loginTheme` và `emailTheme`, cấu hình proxy và lưu trữ PostgreSQL của Keycloak. Tránh tạo lại container dev H2 nếu chưa lưu dữ liệu. Thư mục gói phải cho phép UID Keycloak đọc và chỉ quản trị triển khai có quyền ghi.
2. Ghép `compose.theme.yaml` với Compose hiện tại, giữ cùng project, env và các volume. Duy trì overlay và thư mục phiên bản trong cấu hình vận hành cho các lần tạo lại container sau. Chỉ tạo lại dịch vụ Keycloak trong cửa sổ bảo trì, kiểm tra URL discovery trước khi bật giao diện. Ví dụ khi đứng tại thư mục dự án trên VPS và đã lưu overlay ngay cạnh compose.yaml.

```sh
docker compose --env-file infra.env -f compose.yaml -f compose.theme.yaml config --quiet
docker compose --env-file infra.env -f compose.yaml -f compose.theme.yaml up -d --no-deps --pull never keycloak
```

3. Trong Admin Console, mở realm `helios-office` → Realm settings → Themes. Chọn `hoffice` cho Login theme và Email theme rồi lưu. Giữ nguyên Account theme, Admin theme và realm master. Nếu vận hành bằng kcadm đã đăng nhập, lệnh tương đương là `kcadm.sh update realms/helios-office --no-merge -s loginTheme=hoffice -s emailTheme=hoffice`. Kiểm tra lại hai giá trị sau khi lưu.
4. Thử bằng hộp thư QA đã được phép, kiểm tra thư HTML và văn bản, xác nhận, nhập lại sai, đổi thành công, tự về trang đăng nhập, mở lại liên kết và thử liên kết hết hạn. Không ghi URL có mã vào nhật ký hoặc báo cáo.

Khi cần hoàn tác, khôi phục hai lựa chọn theme trước khi tháo mount. Nếu đang cập nhật từ phiên bản trước, đưa mount về gói cũ và tạo lại riêng Keycloak. Không cần chỉnh bảng dữ liệu hoặc chạy lại seed.
