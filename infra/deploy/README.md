# CORE-31 — tự triển khai Office từ main

VPS160 kiểm tra nhánh `main` mỗi 60 giây sau lượt trước. Không cần khóa SSH/token GitHub, webhook công khai hoặc GitHub Actions. Actions hiện bị khóa billing ở cấp tài khoản (job không bắt đầu); timer chạy kiểm thử trên VPS thay thế.

## Quy trình

1. Đọc SHA public `main`; chỉ nhận commit tiến lên từ bản đang chạy, không tự downgrade/force push.
2. Giải nén Git archive vào `releases/<SHA>`. Build ở container Node image ID đang dùng, uid1000, RAM5GiB/3CPU, không Docker socket hoặc bí mật production. Cần tối thiểu8GiB trống.
3. `npm ci`, Prisma generate, test deploy Python, unit/e2e API, feature audit strict, webpack web/API build, typecheck và lint. Build lỗi giữ nguyên app đang phục vụ; một SHA lỗi không build lại mỗi phút.
4. Kiểm tra checksum migration đã áp và schema. Tự áp migration mở rộng tương thích bản cũ: bảng mới, index thường, UNIQUE INDEX chỉ trên bảng mới trong cùng migration, cột nullable/có default, bỏ NOT NULL của một cột (`ALTER COLUMN … DROP NOT NULL`, đứng riêng). Thay kiểu/xóa/rename/backfill/unique/constraint trên bảng cũ cần migration có kiểm soát riêng. Không reset/seed/db push production.
5. Backup PostgreSQL gồm Keycloak trước chuyển bản. Khi có migration mới, dừng ba writer API/web/worker rồi `prisma migrate deploy`.
6. Chuyển symlink `source`, tạo lại API/web/worker; giữ PostgreSQL/Redis/Keycloak/MinIO. Chờ 3 lượt liên tiếp health tốt, worker heartbeat mới, login200, guard401, và revision cả ba container khớp.
7. Lỗi sau chuyển: quay về app trước. **Không tự restore DB**, tránh mất dữ liệu mới. Nhật ký pending giúp khôi phục khi bị ngắt giữa chừng.

Khi thành công chỉ giữ bản đang chạy + một bản trước; giữ3 dump gần nhất và dump ghim của migration lỗi. Candidate tạm tồn tại trong khi build. Không xóa dữ liệu đính kèm, volume, env, snapshot migration cũ hoặc thư mục không do bộ deploy quản lý. npm cache dùng chung có thể cần dọn thủ công khi lâu ngày; bộ deploy dừng build nếu thiếu dung lượng.

## Cài lần đầu

Chỉ dùng bộ file từ commit đã review, qua phiên quản trị VPS hiện hữu:

```sh
python3 /path/to/reviewed-bundle/install.py
# Kiểm tra main chứa bản production hiện hành trước khi bật.
systemctl start --no-block helios-office-deploy.service
journalctl -fu helios-office-deploy.service
# Chỉ bật sau lượt đầu DEPLOY_OK:
systemctl enable --now helios-office-deploy.timer
```

Installer giữ nguyên compose/app.env/infra.env, chuyển thư mục source hiện tại thành baseline và dùng symlink canonical. Bind mount đang chạy giữ inode nên không restart ở bước cài. Bộ điều khiển tin cậy ở `/opt/helios-office-test/deploy` chỉ root đọc; không tự cập nhật chính nó từ source app. Cập nhật bộ điều khiển bằng installer sau khi review, timer dừng và không có service đang chạy.

## Vận hành

```sh
systemctl status --no-pager helios-office-deploy.timer
journalctl -u helios-office-deploy.service -n 100 --no-pager
cat /opt/helios-office-test/deploy/state.json
# Tạm dừng nhận bản mới (không dừng app):
systemctl stop helios-office-deploy.timer
# Thử lại SHA lỗi sau khi sửa nguyên nhân môi trường:
python3 /opt/helios-office-test/deploy/deploy.py --retry
```

`state.json` ghi active/previous SHA, kết quả, thời gian và lỗi. Không chạy lệnh tay đồng thời; deploy có flock chống trùng. Không sửa symlink khi service đang chạy. Rollback thủ công cần dừng timer, kiểm tra tương thích schema và dùng bản previous đã build; không chỉ `git reset` trong source đang phục vụ.

Mọi push/merge `main` sẽ yêu cầu deploy production; chỉ push code đã sẵn sàng. Nhánh tính năng không tự lên web. Không đưa `.env`, file dump hoặc mật khẩu lên Git. Build mất vài phút, chuyển container có gián đoạn ngắn; đây chưa phải mô hình zero downtime. Khi main đổi trong lúc build, bỏ candidate cũ và nhận đầu main mới ở lượt tiếp theo.


## CT-07 · Chuyển biểu mẫu phụ lục thành PDF

Dựng một lần trên mạng Compose của ứng dụng. Chạy sau khi có mạng và trước khi dùng xem trước hoặc xuất PDF. Kiểm tra tên mạng khi đổi môi trường. Dịch vụ chỉ lắng nghe bên trong mạng Docker. Không thêm port hay proxy ra ngoài.

```sh
docker run -d --name helios-appendix-pdf --network helios-office-test_default \
  --restart unless-stopped --memory 1g --cpus 1 --pids-limit 256 \
  --security-opt=no-new-privileges --cap-drop=ALL --log-opt max-size=10m --log-opt max-file=2 \
  gotenberg/gotenberg@sha256:53073e798c8ef39ea2187e44cb67bab77894ea2509100b94c4fe3b461f7b2996 \
  gotenberg --api-body-limit=36MB --api-timeout=40s --api-disable-download-from --chromium-disable-routes --webhook-disable --libreoffice-deny-private-ips --libreoffice-deny-public-ips --libreoffice-max-queue-size=4 --pdfengines-disable-routes
docker exec helios-office-test-api-1 node -e "fetch('http://helios-appendix-pdf:3000/health').then(r=>r.text()).then(console.log)"
```

API áp dụng phân quyền trước khi tạo DOCX và chỉ gửi tệp đã xử lý tới Gotenberg. Giá trị mặc định của APPENDIX_PDF_ORIGIN là http://helios-appendix-pdf:3000. Chỉ thay bằng dịch vụ nội bộ tin cậy. Khi chuyển đổi thất bại, API trả 503 và vẫn cho tải Word. Nếu gỡ môi trường, dừng và gỡ container này trước khi xóa mạng Docker. Không gắn thư mục dữ liệu của ứng dụng vào bộ chuyển đổi.
